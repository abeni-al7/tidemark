// Times on the notice are UTC, as logs usually are.
export const at = (t: number) => `${new Date(t).toISOString().slice(11, 19)} UTC`
export const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
