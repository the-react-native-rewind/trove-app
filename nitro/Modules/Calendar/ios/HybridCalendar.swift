internal import EventKit
internal import Foundation
internal import NitroModules

final class HybridCalendar: HybridCalendarSpec {
  private let store = EKEventStore()
  private let iso: ISO8601DateFormatter = {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime]
    return formatter
  }()

  func authorizationStatus() throws -> CalendarAccess {
    return Self.access(from: EKEventStore.authorizationStatus(for: .event))
  }

  func requestAccess() throws -> any Promise<CalendarAccess> {
    let current = Self.access(from: EKEventStore.authorizationStatus(for: .event))
    if current == .authorized || current == .denied {
      return .resolved(with: current)
    }

    let promise: any Promise<CalendarAccess> = .pending()
    let finish: (Bool, Error?) -> Void = { [weak self] granted, _ in
      guard let self else {
        promise.resolve(result: granted ? .authorized : .denied)
        return
      }
      if granted {
        promise.resolve(result: .authorized)
        return
      }
      promise.resolve(result: (try? self.authorizationStatus()) ?? .denied)
    }

    if #available(iOS 17.0, *) {
      store.requestFullAccessToEvents(completion: finish)
    } else {
      store.requestAccess(to: .event, completion: finish)
    }
    return promise
  }

  func eventsForDay(day: String) throws -> any Promise<[CalendarEvent]> {
    let promise: any Promise<[CalendarEvent]> = .pending()
    let access = Self.access(from: EKEventStore.authorizationStatus(for: .event))
    guard access == .authorized else {
      promise.resolve(result: [])
      return promise
    }
    guard let bounds = Self.dayBounds(day) else {
      promise.resolve(result: [])
      return promise
    }

    let predicate = store.predicateForEvents(withStart: bounds.start, end: bounds.end, calendars: nil)
    let events = store.events(matching: predicate)
      .filter { event in
        event.status != .canceled
      }
      .sorted { left, right in
        if left.startDate != right.startDate {
          return left.startDate < right.startDate
        }
        return (left.eventIdentifier ?? "") < (right.eventIdentifier ?? "")
      }
      .map { event in
        let start = event.startDate ?? bounds.start
        let end = event.endDate ?? start
        let identifier = event.eventIdentifier
          ?? "\(event.calendarItemIdentifier)-\(self.iso.string(from: start))"
        let title = (event.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return CalendarEvent(
          id: identifier,
          title: title.isEmpty ? "Busy" : title,
          startAt: self.iso.string(from: start),
          endAt: self.iso.string(from: end),
          allDay: event.isAllDay
        )
      }
    promise.resolve(result: events)
    return promise
  }

  private static func access(from status: EKAuthorizationStatus) -> CalendarAccess {
    if #available(iOS 17.0, *) {
      switch status {
      case .fullAccess:
        return .authorized
      case .notDetermined:
        return .notdetermined
      case .denied, .restricted, .writeOnly:
        return .denied
      @unknown default:
        return .denied
      }
    }
    switch status {
    case .authorized:
      return .authorized
    case .notDetermined:
      return .notdetermined
    case .denied, .restricted:
      return .denied
    default:
      return .denied
    }
  }

  private static func dayBounds(_ day: String) -> (start: Date, end: Date)? {
    let parts = day.split(separator: "-")
    guard parts.count == 3,
          let year = Int(parts[0]),
          let month = Int(parts[1]),
          let dayOfMonth = Int(parts[2])
    else {
      return nil
    }
    var components = DateComponents()
    components.year = year
    components.month = month
    components.day = dayOfMonth
    let calendar = Foundation.Calendar.current
    guard let start = calendar.date(from: components),
          let end = calendar.date(byAdding: .day, value: 1, to: start)
    else {
      return nil
    }
    return (start, end)
  }
}
