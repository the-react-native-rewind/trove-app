package com.margelo.nitro.app.celebration

class HybridCelebration : HybridCelebrationSpec() {
  companion object : HybridCelebrationSpec.Companion {
    override fun playActionSpark() {
      // Particle overlays are iOS and Mac Catalyst only.
    }

    override fun playConfetti() {
      // Particle overlays are iOS and Mac Catalyst only.
    }
  }
}
