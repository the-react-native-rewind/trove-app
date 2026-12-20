package com.margelo.nitro.app.calendar

import com.margelo.nitro.core.Promise

class HybridCalendar : HybridCalendarSpec() {
  override fun authorizationStatus(): CalendarAccess = CalendarAccess.UNAVAILABLE

  override fun requestAccess(): Promise<CalendarAccess> {
    return Promise.resolved(CalendarAccess.UNAVAILABLE)
  }

  override fun eventsForDay(day: String): Promise<Array<CalendarEvent>> {
    return Promise.resolved(emptyArray())
  }

  companion object : HybridCalendarSpec.Companion {
    override fun constructor() = HybridCalendar()
  }
}
