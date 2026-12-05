import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { scanContent } from '../../../scripts/lint-migrations'

describe('lint-migrations invariants (INV-11)', () => {
  it('computes exact line numbers for allow annotations after arbitrary statement-breakpoints', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 15 }),
        fc.stringMatching(/^[a-z][a-z0-9_]{1,12}$/),
        (prefixCount, col) => {
          const prefix = Array.from(
            { length: prefixCount },
            (_, i) => `SELECT ${i};--> statement-breakpoint\n`,
          ).join('')

          const withoutAllow = `${prefix}ALTER TABLE "t" DROP COLUMN "${col}";\n`
          const resBlocked = scanContent('0099_test.sql', withoutAllow)
          expect(resBlocked.risks.map((r) => r.rule)).toContain(
            'no-drop-column',
          )
          // Statement sits on line prefixCount + 1 (zero drift across breakpoints)
          expect(resBlocked.risks[0].line).toBe(prefixCount + 1)

          const withAllow = `${prefix}-- migration-lint:allow=no-drop-column reason=staged cleanup\nALTER TABLE "t" DROP COLUMN "${col}";\n`
          const resAllowed = scanContent('0099_test.sql', withAllow)
          expect(resAllowed.risks).toEqual([])
          expect(resAllowed.warnings).toEqual([])
        },
      ),
      { numRuns: 80 },
    )
  })

  it('catches optional-COLUMN DDL and multi-action ADD NOT NULL without false positives on safe ALTER COLUMN DROP', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z][a-z0-9_]{1,12}$/),
        fc.stringMatching(/^[a-z][a-z0-9_]{1,12}$/),
        (colA, colB) => {
          // Optional COLUMN keyword omitted
          expect(
            scanContent('0099.sql', `ALTER TABLE t ADD ${colA} text NOT NULL;`)
              .risks,
          ).toHaveLength(1)
          expect(
            scanContent('0099.sql', `ALTER TABLE t DROP ${colA};`).risks,
          ).toHaveLength(1)
          expect(
            scanContent('0099.sql', `ALTER TABLE t RENAME ${colA} TO ${colB};`)
              .risks,
          ).toHaveLength(1)

          // Multi-action: second action has DEFAULT, first does not -> still caught
          expect(
            scanContent(
              '0099.sql',
              `ALTER TABLE t ADD COLUMN ${colA} text NOT NULL, ADD COLUMN ${colB} text DEFAULT 'x';`,
            ).risks.map((r) => r.rule),
          ).toContain('no-bare-not-null-add')

          // Safe DDL: DROP NOT NULL, DROP DEFAULT, DROP CONSTRAINT
          expect(
            scanContent(
              '0099.sql',
              `ALTER TABLE t ALTER COLUMN ${colA} DROP NOT NULL;\nALTER TABLE t ALTER COLUMN ${colA} DROP DEFAULT;\nALTER TABLE t DROP CONSTRAINT "${colA}_fk";`,
            ).risks,
          ).toEqual([])
        },
      ),
      { numRuns: 80 },
    )
  })
})
