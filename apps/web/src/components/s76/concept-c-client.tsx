'use client';

import Link from 'next/link';
import { useState } from 'react';
import c from './concept-c.module.css';

type Row = {
  id: string;
  slug: string;
  name: string;
  place: string;
  roles: string;
  methods: string;
  demo: boolean;
  teas: number;
  cells: number[];
};

/**
 * Supplier × grade matrix. A real table on wide screens; on phones each row
 * becomes a supplier card listing only the grades it carries. The grade
 * filter narrows rows to suppliers listing that grade. Every row renders on
 * the server, so the table reads in full without JavaScript.
 */
export function GradeMatrix({
  grades,
  rows,
}: {
  grades: { slug: string; name: string }[];
  rows: Row[];
}) {
  const [grade, setGrade] = useState(-1);
  const shown = grade < 0 ? rows : rows.filter((r) => r.cells[grade]! > 0);
  return (
    <div>
      <div className={c.matrixTools}>
        <label htmlFor="c-grade">Show suppliers listing</label>
        <select
          id="c-grade"
          value={grade}
          onChange={(e) => setGrade(Number(e.target.value))}
        >
          <option value={-1}>Any grade</option>
          {grades.map((g, i) => (
            <option key={g.slug} value={i}>
              {g.name}
            </option>
          ))}
        </select>
        <p aria-live="polite" className={c.matrixCount}>
          {shown.length} of {rows.length} suppliers
        </p>
      </div>
      <div className={c.tableWrap}>
        <table className={c.table}>
          <caption className={c.srOnly}>
            Number of listed teas by supplier and grade
          </caption>
          <thead>
            <tr>
              <th scope="col">Supplier</th>
              {grades.map((g, i) => (
                <th
                  key={g.slug}
                  scope="col"
                  data-active={grade === i || undefined}
                >
                  {g.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <th scope="row">
                  <Link href={`/companies/${r.slug}`} className={c.rowName}>
                    {r.name}
                  </Link>
                  <span className={c.rowMeta}>
                    {r.place}
                    {r.methods ? ` · ${r.methods}` : ''}
                  </span>
                  {r.demo && (
                    <span className={c.rowDemo}>Demo · fictional</span>
                  )}
                </th>
                {r.cells.map((n, i) => (
                  <td
                    key={grades[i]!.slug}
                    data-label={grades[i]!.name}
                    data-empty={n === 0 || undefined}
                    data-active={grade === i || undefined}
                  >
                    {n > 0 ? (
                      <>
                        <span className={c.cellDot} aria-hidden="true" />
                        {n}
                        <span className={c.srOnly}>
                          {n === 1 ? ' tea' : ' teas'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className={c.srOnly}>none</span>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && (
        <p className={c.matrixEmpty}>No listed supplier carries that grade.</p>
      )}
    </div>
  );
}
