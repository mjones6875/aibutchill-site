// Shows a YYYY-MM-DD date from the content (a news week, a story's event or checked date) the way
// the approved labels read ("Week of Jan 4, 2027"): short US month, day and year, in UTC so the
// day never shifts with the builder's time zone.
const format = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
export const showDate = (iso: string): string => format.format(new Date(`${iso}T00:00:00Z`));
