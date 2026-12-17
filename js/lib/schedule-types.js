// Shared JSDoc domain types for scheduling and time boundaries (zero runtime code).
/** @typedef {[number, number] | [string, string]} FreeWindow */
/** @typedef {[number, number]} MinuteWindow */
/** @typedef {{ from: string, to: string, label?: string, byDay: Record<string, FreeWindow[]> }} FreeRange */
/** @typedef {{ weekday?: FreeWindow[], weekend?: FreeWindow[], byDay?: Record<string, FreeWindow[]>, ranges?: FreeRange[] }} AvailabilityTemplate */
/** @typedef {{ date: string, slot?: number, hours?: number, startMin?: number, durationMin?: number, start?: string, minutes?: number, title?: string }} BusyBlock */
/** @typedef {{ pursuitId: string, date: string, slot?: number, hours?: number, startMin?: number, durationMin?: number, start?: string, minutes?: number }} ScheduleBlock */
/** @typedef {{ id: string, title?: string, scheduleType?: string, cadence?: string, timesPerWeek?: number, allowedDates?: string[], requiredDates?: string[], sessionMinutes?: number, effortHours?: number, effortMinutes?: number, deadline?: string, minSession?: number, maxSession?: number, minSessionMinutes?: number, maxSessionMinutes?: number, after?: string }} Pursuit */
/** @typedef {{ start: string, days: number, dailyCapHours: number, availability?: AvailabilityTemplate, ranges?: FreeRange[], overrides?: Record<string, FreeWindow[]>, busy?: BusyBlock[], pursuits: Pursuit[], pins?: ScheduleBlock[], planned?: Record<string, number> }} ScheduleInput */
/** @typedef {{ pursuitId: string, hours?: number, minutes?: number, reason?: string }} UnscheduledEntry */
/** @typedef {{ blocks: ScheduleBlock[], unscheduled?: UnscheduledEntry[], notes?: string, errors?: ScheduleViolation[] }} ScheduleProposal */
/** @typedef {{ code: string, message: string, pin?: boolean, block?: ScheduleBlock, date?: string, pursuitId?: string, pursuits?: Array<{ pursuitId: string, placed: number, fits: number }> }} ScheduleViolation */

export {};
