// The Aeries SQL behind the Interventions page. Kept apart from the loader so the text
// can be read, tested and run by hand (scripts/aeries-probe-interventions.ts).
//
// Every query is limited the same way, by lib/aeries from the session:
//   @@asc                the school picker, within the user's own schools
//   @@mystudents(s.ID)   for a classroom-level user, only their own students
//
// Sources (current school year database):
//   TRM   term dates per school (TM 1-4: quarters, or trimesters at elementary schools)
//   GRP   what each grade reporting window is ("1st Quarter Progress Report", ...)
//   GRD   marks per student per section; an F in window n is `Mn like 'F%'`
//   ADS   discipline incidents (referrals); DSP their dispositions (suspension days, COST)
//   INV   intervention records: CT = area (01 ELA, 02 Math, 03 Behavior, 04 Attendance,
//         05 Social/Emotional, 06 ELD), LV = tier (T2, T3), CD 04 = COST referral
//   SLUSD_RLSTAR   STAR results: TestPart, PPerformanceLevel 1-4
//   CSE   special education record; STU.LF = 3 is an English learner

const STUDENTS = `
students as (
  select s.ID, s.SC, s.SN, s.LN, s.FN, s.GR, s.LF
  from STU s
  where s.DEL = 0 and s.TG = '' and s.SC = @@asc and @@mystudents(s.ID)
)`;

const TERMS = `
terms as (
  select t.SC, t.TM, t.D1, t.D2
  from TRM t
  where t.DEL = 0 and t.TM in ('1', '2', '3', '4') and t.D1 is not null and t.D2 is not null
)`;

/** One row per school term: SC, TM, D1, D2. */
export const TERMS_SQL = `
select t.SC, t.TM, t.D1, t.D2
from TRM t
where t.DEL = 0 and t.TM in ('1', '2', '3', '4') and t.D1 is not null and t.D2 is not null and t.SC = @@asc`;

/** One row per school: the description of each grade reporting window (T1..T12). */
export const GRADE_WINDOWS_SQL = `
select g.SC, g.T1, g.T2, g.T3, g.T4, g.T5, g.T6, g.T7, g.T8, g.T9, g.T10, g.T11, g.T12
from GRP g
where g.DEL = 0 and g.SC = @@asc`;

const fCount = (n: number) => `sum(case when g.M${n} like 'F%' then 1 else 0 end) as F${n}`;
const WINDOWS = Array.from({ length: 12 }, (_unused, index) => index + 1);

/** One row per student with at least one F: ID, F1..F12 (F marks per reporting window). */
export const GRADES_SQL = `
with ${STUDENTS.trim()}
select s.ID, ${WINDOWS.map(fCount).join(", ")}
from students s
join GRD g on g.SC = s.SC and g.SN = s.SN and g.DEL = 0
group by s.ID
having ${WINDOWS.map((n) => `sum(case when g.M${n} like 'F%' then 1 else 0 end)`).join(" + ")} > 0`;

/**
 * One row per student per term with a discipline incident: ID, TM, REFERRALS (incidents),
 * SUSDAYS (days on dispositions whose code starts SUS), COST (a COST referral disposition).
 */
export const DISCIPLINE_SQL = `
with ${STUDENTS.trim()},
${TERMS.trim()}
select s.ID, t.TM,
  count(distinct a.SQ) as REFERRALS,
  sum(case when d.DS like 'SUS%' then isnull(d.DY, 0) else 0 end) as SUSDAYS,
  max(case when d.DS = 'COST' then 1 else 0 end) as COST
from students s
join terms t on t.SC = s.SC
join ADS a on a.PID = s.ID and a.DEL = 0 and a.DT >= t.D1 and a.DT < dateadd(day, 1, t.D2)
left join DSP d on d.PID = a.PID and d.SQ = a.SQ and d.DEL = 0
group by s.ID, t.TM`;

// The tier of one intervention record: 3 = Tier 3, 2 = Tier 2, 1 = recorded with no tier.
const TIER = `case i.LV when 'T3' then 3 when 'T2' then 2 else 1 end`;
// The area comes from INV.CT; older records with no area fall back to what the code means.
const ACADEMIC = `(i.CT in ('01', '02', '06') or (i.CT = '' and i.CD in ('OA', 'LA', 'PO', 'PS', 'SR', '01', '05')))`;
const BEHAVIORAL = `(i.CT in ('03', '05') or (i.CT = '' and i.CD in ('OB', 'OS', 'LB', 'AS', 'PR', '02', '03', '1')))`;
const ATTENDANCE = `(i.CT = '04' or (i.CT = '' and i.CD in ('A', 'AT', '2')))`;

/**
 * One row per student per term with an intervention record: ID, TM, the highest tier in
 * each area (ACADEMIC, BEHAVIORAL, ATTENDANCE; 0 = none) and COST (a COST referral).
 */
export const INTERVENTIONS_SQL = `
with ${STUDENTS.trim()},
${TERMS.trim()}
select s.ID, t.TM,
  max(case when ${ACADEMIC} then ${TIER} else 0 end) as ACADEMIC,
  max(case when ${BEHAVIORAL} then ${TIER} else 0 end) as BEHAVIORAL,
  max(case when ${ATTENDANCE} then ${TIER} else 0 end) as ATTENDANCE,
  max(case when i.CD = '04' then 1 else 0 end) as COST
from students s
join terms t on t.SC = s.SC
join INV i on i.PID = s.ID and i.DEL = 0 and i.DT >= t.D1 and i.DT < dateadd(day, 1, t.D2)
group by s.ID, t.TM`;

/**
 * One row per active student in scope: ID, SC, LN, FN, GR, EL, SPED and their latest STAR
 * level this school year in reading (part 1), math (part 2) and early literacy (part 3).
 */
export const STUDENTS_SQL = `
with ${STUDENTS.trim()},
star as (
  select x.StudentID, x.TestPart, x.PPerformanceLevel
  from (
    select r.StudentID, r.TestPart, r.PPerformanceLevel,
      row_number() over (partition by r.StudentID, r.TestPart order by r.TestDate desc) as rn
    from SLUSD_RLSTAR r
    where r.TestPart in (1, 2, 3)
      and r.TestDate >= (select min(y.D1) from TRM y where y.DEL = 0 and y.TM = 'Y')
  ) x
  where x.rn = 1
)
select s.ID, s.SC, s.LN, s.FN, s.GR,
  case when s.LF = '3' then 1 else 0 end as EL,
  case when exists (select 1 from CSE c where c.ID = s.ID and c.DEL = 0 and c.ED is not null and c.XD is null) then 1 else 0 end as SPED,
  max(case when st.TestPart = 1 then st.PPerformanceLevel end) as READING,
  max(case when st.TestPart = 2 then st.PPerformanceLevel end) as MATH,
  max(case when st.TestPart = 3 then st.PPerformanceLevel end) as EARLYLIT
from students s
left join star st on st.StudentID = s.ID
group by s.ID, s.SC, s.LN, s.FN, s.GR, s.LF`;
