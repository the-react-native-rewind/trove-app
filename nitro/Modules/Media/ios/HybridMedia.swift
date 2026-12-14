internal import AVFoundation
internal import AVKit
internal import Foundation
internal import NitroModules
internal import PhotosUI
internal import UIKit
internal import UniformTypeIdentifiers

final class HybridMedia: HybridMediaSpec {
  private var pickSession: PickSession?
  private let sounds = SoundBoard()

  // MARK: Picking

  func pick(options: PickOptions) throws -> any Promise<[PickedMedia]> {
    let promise: any Promise<[PickedMedia]> = .pending()
    guard let presenter = Self.topViewController() else {
      promise.reject(error: RuntimeError("No view controller is available to show the photo picker."))
      return promise
    }
    var configuration = PHPickerConfiguration()
    configuration.selectionLimit = 1
    // Without this a HEVC video can arrive in a form browsers cannot play.
    configuration.preferredAssetRepresentationMode = .compatible
    switch (options.images, options.videos) {
    case (true, false): configuration.filter = .images
    case (false, true): configuration.filter = .videos
    default: configuration.filter = .any(of: [.images, .videos])
    }
    let session = PickSession(options: options) { [weak self] result in
      self?.pickSession = nil
      switch result {
      case .success(let media): promise.resolve(result: media)
      case .failure(let error): promise.reject(error: error)
      }
    }
    pickSession = session
    let picker = PHPickerViewController(configuration: configuration)
    picker.delegate = session
    picker.presentationController?.delegate = session
    presenter.present(picker, animated: true)
    return promise
  }

  // MARK: Upload

  func upload(fileUri: String, url: String, headers: [String: String]) throws -> any Promise<UploadResult> {
    let promise: any Promise<UploadResult> = .pending()
    guard let target = URL(string: url) else {
      promise.reject(error: RuntimeError("The upload address is not a valid URL."))
      return promise
    }
    let file = URL(string: fileUri).flatMap { $0.isFileURL ? $0 : nil } ?? URL(fileURLWithPath: fileUri)
    var request = URLRequest(url: target)
    request.httpMethod = "POST"
    for (name, value) in headers {
      request.setValue(value, forHTTPHeaderField: name)
    }
    let task = URLSession.shared.uploadTask(with: request, fromFile: file) { data, response, error in
      if let error {
        promise.reject(error: error)
        return
      }
      let status = (response as? HTTPURLResponse)?.statusCode ?? 0
      let body = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
      promise.resolve(result: UploadResult(status: Double(status), body: body))
    }
    task.resume()
    return promise
  }

  // MARK: Video

  func playVideo(url: String) throws {
    guard let target = URL(string: url), let presenter = Self.topViewController() else { return }
    // A film should sound even with the ring switch off.
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
    let player = AVPlayer(url: target)
    let controller = AVPlayerViewController()
    controller.player = player
    presenter.present(controller, animated: true) {
      player.play()
    }
  }

  // MARK: Sound

  func loadSound(name: String) throws {
    sounds.load(name)
  }

  func playSound(name: String, rate: Double) throws {
    sounds.play(name, rate: rate)
  }

  /// The view controller currently on top, so sheets can present from sheets.
  static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let window = scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
    var top = window?.rootViewController
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }
}

/// One showing of the photo picker. Copies what was picked into the temporary
/// folder: an image as a JPEG no larger than asked, a video as it is.
private final class PickSession: NSObject, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  private let options: PickOptions
  private var finish: ((Result<[PickedMedia], any Error>) -> Void)?

  init(options: PickOptions, finish: @escaping (Result<[PickedMedia], any Error>) -> Void) {
    self.options = options
    self.finish = finish
  }

  private func complete(_ result: Result<[PickedMedia], any Error>) {
    DispatchQueue.main.async {
      let finish = self.finish
      self.finish = nil
      finish?(result)
    }
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    complete(.success([]))
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    guard let provider = results.first?.itemProvider else {
      complete(.success([]))
      return
    }
    if provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier) {
      loadVideo(from: provider)
    } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
      loadImage(from: provider)
    } else {
      complete(.failure(RuntimeError("That item is not a photo or a video.")))
    }
  }

  private func loadImage(from provider: NSItemProvider) {
    let options = self.options
    provider.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { [weak self] data, error in
      guard let self else { return }
      guard let data, let source = CGImageSourceCreateWithData(data as CFData, nil) else {
        self.complete(.failure(error ?? RuntimeError("The photo could not be read.")))
        return
      }
      // A thumbnail at full size applies the photo's rotation and decodes
      // once at the size wanted, without holding the original in memory.
      let longest = max(1, options.maxDimension)
      let thumbnail: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: longest,
      ]
      guard var image = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbnail as CFDictionary) else {
        self.complete(.failure(RuntimeError("The photo could not be read.")))
        return
      }
      if options.square, image.width != image.height {
        let side = min(image.width, image.height)
        let crop = CGRect(x: (image.width - side) / 2, y: (image.height - side) / 2, width: side, height: side)
        image = image.cropping(to: crop) ?? image
      }
      let quality = CGFloat(min(1, max(0.1, options.quality)))
      guard let jpeg = UIImage(cgImage: image).jpegData(compressionQuality: quality) else {
        self.complete(.failure(RuntimeError("The photo could not be saved.")))
        return
      }
      let file = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).jpg")
      do {
        try jpeg.write(to: file, options: .atomic)
        self.complete(.success([
          PickedMedia(uri: file.absoluteString, kind: .image, width: Double(image.width), height: Double(image.height), mimeType: "image/jpeg")
        ]))
      } catch {
        self.complete(.failure(error))
      }
    }
  }

  private func loadVideo(from provider: NSItemProvider) {
    provider.loadFileRepresentation(forTypeIdentifier: UTType.movie.identifier) { [weak self] url, error in
      guard let self else { return }
      guard let url else {
        self.complete(.failure(error ?? RuntimeError("The video could not be read.")))
        return
      }
      // The file handed over is deleted when this block returns.
      let ext = url.pathExtension.isEmpty ? "mov" : url.pathExtension.lowercased()
      let file = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).\(ext)")
      do {
        try FileManager.default.copyItem(at: url, to: file)
      } catch {
        self.complete(.failure(error))
        return
      }
      var size = CGSize.zero
      if let track = AVURLAsset(url: file).tracks(withMediaType: .video).first {
        let natural = track.naturalSize.applying(track.preferredTransform)
        size = CGSize(width: abs(natural.width), height: abs(natural.height))
      }
      let mimeType = ext == "mp4" || ext == "m4v" ? "video/mp4" : "video/quicktime"
      self.complete(.success([
        PickedMedia(uri: file.absoluteString, kind: .video, width: Double(size.width), height: Double(size.height), mimeType: mimeType)
      ]))
    }
  }
}

/// Short bundled sounds, played through a varispeed unit so that a faster
/// rate also raises the pitch.
private final class SoundBoard {
  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private let varispeed = AVAudioUnitVarispeed()
  private var buffers: [String: AVAudioPCMBuffer] = [:]
  private var connectedFormat: AVAudioFormat?
  private var sessionReady = false

  init() {
    engine.attach(player)
    engine.attach(varispeed)
  }

  @discardableResult
  func load(_ name: String) -> AVAudioPCMBuffer? {
    if let buffer = buffers[name] { return buffer }
    let parts = name.split(separator: ".", maxSplits: 1).map(String.init)
    let resource = parts.first ?? name
    let ext = parts.count > 1 ? parts[1] : "wav"
    guard let url = Bundle.main.url(forResource: resource, withExtension: ext),
          let file = try? AVAudioFile(forReading: url),
          let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)),
          (try? file.read(into: buffer)) != nil
    else { return nil }
    buffers[name] = buffer
    return buffer
  }

  func play(_ name: String, rate: Double) {
    guard let buffer = load(name) else { return }
    if !sessionReady {
      // Ambient obeys the ring switch and plays alongside other audio.
      try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
      sessionReady = true
    }
    if connectedFormat != buffer.format {
      engine.stop()
      engine.connect(player, to: varispeed, format: buffer.format)
      engine.connect(varispeed, to: engine.mainMixerNode, format: buffer.format)
      connectedFormat = buffer.format
    }
    if !engine.isRunning {
      engine.prepare()
      guard (try? engine.start()) != nil else { return }
    }
    varispeed.rate = Float(min(4, max(0.25, rate)))
    player.stop()
    player.scheduleBuffer(buffer, at: nil, options: .interrupts)
    player.play()
  }
}
