// The Aeries SQL behind the home page snapshot cards. Kept apart from the loader so the
// text can be checked by the tests and run by hand (scripts/aeries-probe-snapshot.ts).
//
// @@asc is filled by lib/aeries from the session: the school picker, limited to the
// user's own schools. Nothing else in these queries varies.

/** Active students: the district's Daily Enrollment (ADA) rule. */
const ACTIVE_STUDENTS = `stu.DEL = 0 and stu.TG = '' and stu.GR not in (-2, 14, 17, 18) and stu.SP not in ('K', 'N') and stu.SC = @@asc`;

/** One row per grade level: GR, N. */
export const ENROLLMENT_SQL = `
select stu.GR as GR, count(*) as N
from STU stu
where ${ACTIVE_STUDENTS}
group by stu.GR`;

// One row of totals. A school day is a DAY row with a blank holiday flag, before today
// (today's attendance is still being taken) and on or after the student's entry date.
// An absence is an all-day code (ATT.AL) that the school's ABS table does not count as
// present (ABS.AD = 0); tardies and school business count as present.
export const ATTENDANCE_SQL = `
with students as (
  select stu.SC, stu.SN, stu.ED
  from STU stu
  where ${ACTIVE_STUDENTS}
),
enrolled as (
  select s.SC, s.SN, count(*) as days
  from students s
  join DAY d on d.SC = s.SC and d.HO = '' and d.DT < cast(getdate() as date) and d.DT >= isnull(s.ED, d.DT)
  group by s.SC, s.SN
),
absent as (
  select s.SC, s.SN, count(*) as days
  from students s
  join ATT a on a.SC = s.SC and a.SN = s.SN and a.DEL = 0 and a.AL <> ''
  join ABS b on b.SC = a.SC and b.CD = a.AL and b.AD = 0
  join DAY d on d.SC = a.SC and d.DY = a.DY and d.HO = '' and d.DT < cast(getdate() as date) and d.DT >= isnull(s.ED, d.DT)
  group by s.SC, s.SN
)
select count(*) as students,
       isnull(sum(e.days), 0) as enrolledDays,
       isnull(sum(isnull(a.days, 0)), 0) as absentDays,
       isnull(sum(case when e.days >= 31 then 1 else 0 end), 0) as eligible,
       isnull(sum(case when e.days >= 31 and isnull(a.days, 0) * 10 >= e.days then 1 else 0 end), 0) as chronic
from enrolled e
left join absent a on a.SC = e.SC and a.SN = e.SN`;
