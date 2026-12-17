import { sql } from 'drizzle-orm';
import { pool } from './src/db/client.js';
import { withTenant } from './src/lib/tenant.js';

await withTenant(
  { schoolId: '00000000-0000-0000-0000-000000000000', role: 'super_admin' },
  async (tx) => {
    const totals = await tx.execute(sql`
      select count(*)::int as total,
             count(distinct (student_id, date))::int as distinct_student_date,
             count(*) filter (where period is null)::int as null_period,
             min(date) as first_date,
             max(date) as last_date
      from attendance_records
    `);
    console.log('totals', totals.rows);

    const periods = await tx.execute(sql`
      select coalesce(period, '(null)') as period, count(*)::int as rows
      from attendance_records group by 1 order by 2 desc
    `);
    console.log('periods', periods.rows);

    const duplicates = await tx.execute(sql`
      select student_id, date, count(*)::int as rows
      from attendance_records
      group by 1, 2 having count(*) > 1
      limit 10
    `);
    console.log('duplicates', duplicates.rows);

    const byDate = await tx.execute(sql`
      select date, count(*)::int as rows
      from attendance_records group by 1 order by 1 desc limit 5
    `);
    console.log('recent dates', byDate.rows);
  },
);

await pool.end();
