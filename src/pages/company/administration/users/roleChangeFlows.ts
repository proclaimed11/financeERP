/**
 * ==========================================================================================
 *  ROLE CHANGE FLOWS: who approves a new role or a branch transfer (the company's agreed rules)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link FLOW_RULES}: the 7 rules every chain follows (e.g. the person being changed never approves)
 *   2. {@link FLOW_TABLES}: the agreed flows. A1 / A2 = a new role at Head Branch / inside a branch, B = branch to
 *      branch, C = Head Branch to a branch, D = a branch to Head Branch. The Approval Hierarchy page shows them as
 *      read-only tables, so both screens read the same rules
 *   3. {@link expectedChain}: for one change (who the person is now, what they become, who asks), picks the table row,
 *      drops the person and the requester ({@link stepLabel} names each step), and says when the change is blocked
 *   4. The server builds the real chain; this is the expected one, shown in the Edit user form before sending
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Shapes

/** A system role's fixed key (roleCode). */
export type RoleCode = 'ADMIN' | 'MANAGER' | 'ACCOUNTANT'

/** Where an approver sits: Head Branch, the person's own branch, or the branch they are moving to. */
type StepPlace = 'head' | 'branch' | 'new'

/** One approver in a flow, e.g. Head Manager, or the new branch's Branch Admin. */
type StepDef = { code: RoleCode; place: StepPlace; other?: boolean }

/** One row of a flow table. */
type FlowRow = {
  /** what the row is about, e.g. "Branch Manager → Branch Admin" */
  who: string
  /** the person's role now (A1, A2, B, C) */
  from?: RoleCode
  /** the role they get (A1, A2, D) */
  to?: RoleCode[]
  steps: StepDef[]
  note: string
  /** blocked when the person is the last Admin of the place they hold now (rule 2) */
  lastAdminBlock?: boolean
}

/** A flow table: A1, A2, B, C or D. */
export type FlowTable = { key: 'A1' | 'A2' | 'B' | 'C' | 'D'; title: string; hint: string; rows: FlowRow[] }

/** A place: Head Branch (branchId null) or one branch. */
export type Spot = { code: string | null; branchId: string | null }

/** One approver as shown on screen. */
export type ExpectedStep = { label: string }

/** What the Edit user form shows. */
export type ExpectedChain = {
  /** e.g. "Role change inside a branch" */
  table: string
  steps: ExpectedStep[]
  /** short notes: why this flow, notices, skipped people */
  notes: string[]
  /** why the change cannot be sent, or null */
  blocked: string | null
}

// #endregion

// #region The agreed rules and flows

/** The 7 rules, one line each. */
export const FLOW_RULES: { no: string; text: string }[] = [
  { no: '1a', text: 'The person being changed never approves; his step passes to the next person up.' },
  { no: '1b', text: "The requester's step is skipped, unless no one else is left (then he approves alone, and it is logged)." },
  { no: '2', text: 'The last Admin of a place cannot be moved or changed; appoint a successor first.' },
  { no: '3', text: 'The receiving side signs: whoever the person reports to after the change approves it.' },
  { no: '4', text: 'The branch being left only gets a notice; it cannot block the move.' },
  { no: '5', text: 'Making someone Head Admin is always logged, and all head staff are notified.' },
  { no: '6', text: 'Nobody can change their own role.' },
  { no: '7', text: 'The Head Accountant signs only branch-accountant matters (a Branch Accountant transfer).' },
]

/** Shorthands for the steps below. */
const HA: StepDef = { code: 'ADMIN', place: 'head' }
const HM: StepDef = { code: 'MANAGER', place: 'head' }
const HACC: StepDef = { code: 'ACCOUNTANT', place: 'head' }
const OTHER_HA: StepDef = { code: 'ADMIN', place: 'head', other: true }
const BA: StepDef = { code: 'ADMIN', place: 'branch' }
const NEW_BM: StepDef = { code: 'MANAGER', place: 'new' }
const NEW_BA: StepDef = { code: 'ADMIN', place: 'new' }

/** The agreed flows (docs: backend issues, item 6). */
export const FLOW_TABLES: FlowTable[] = [
  {
    key: 'A1',
    title: 'Role change at Head Branch',
    hint: 'Same place, new role',
    rows: [
      { who: 'Head Accountant → Head Manager', from: 'ACCOUNTANT', to: ['MANAGER'], steps: [HA], note: 'Promotion.' },
      { who: 'Head Manager → Head Accountant', from: 'MANAGER', to: ['ACCOUNTANT'], steps: [HA], note: 'Demotion.' },
      { who: 'Head Accountant → Head Admin', from: 'ACCOUNTANT', to: ['ADMIN'], steps: [HM, HA], note: 'A new Head Admin is always written to the audit log, and all head staff are notified.' },
      { who: 'Head Manager → Head Admin', from: 'MANAGER', to: ['ADMIN'], steps: [HA], note: 'A new Head Admin is always written to the audit log, and all head staff are notified.' },
      {
        who: 'Head Admin → Head Manager / Head Accountant',
        from: 'ADMIN',
        to: ['MANAGER', 'ACCOUNTANT'],
        steps: [OTHER_HA],
        note: 'Not allowed if he is the only Head Admin: Head Branch must always keep one. Appoint another Head Admin first.',
        lastAdminBlock: true,
      },
    ],
  },
  {
    key: 'A2',
    title: 'Role change inside a branch',
    hint: 'Same branch, new role',
    rows: [
      { who: 'Branch Accountant → Branch Manager', from: 'ACCOUNTANT', to: ['MANAGER'], steps: [BA], note: 'Promotion inside the branch.' },
      { who: 'Branch Manager → Branch Accountant', from: 'MANAGER', to: ['ACCOUNTANT'], steps: [BA], note: 'Demotion.' },
      {
        who: 'Branch Accountant → Branch Admin',
        from: 'ACCOUNTANT',
        to: ['ADMIN'],
        steps: [HM, HA],
        note: 'A Branch Admin runs the branch, so Head Branch decides.',
      },
      {
        who: 'Branch Manager → Branch Admin',
        from: 'MANAGER',
        to: ['ADMIN'],
        steps: [HM, HA],
        note: 'A Branch Admin runs the branch, so Head Branch decides.',
      },
      {
        who: 'Branch Admin → Branch Manager / Branch Accountant',
        from: 'ADMIN',
        to: ['MANAGER', 'ACCOUNTANT'],
        steps: [HM, HA],
        note: "Not allowed if he is the branch's only Branch Admin: every branch must keep one. Appoint another first.",
        lastAdminBlock: true,
      },
    ],
  },
  {
    key: 'B',
    title: 'Branch to branch',
    hint: 'Moves between two branches',
    rows: [
      {
        who: 'Branch Accountant',
        from: 'ACCOUNTANT',
        steps: [HACC, HM, HA, NEW_BM, NEW_BA],
        note: "The Head Accountant signs only here, because it is an accountant matter. The new branch's Manager and Admin acknowledge the arrival.",
      },
      { who: 'Branch Manager', from: 'MANAGER', steps: [HM, HA, NEW_BA], note: 'The new Branch Admin acknowledges the arrival.' },
      {
        who: 'Branch Admin',
        from: 'ADMIN',
        steps: [HA],
        note: 'Head Branch alone decides. Not allowed if he is the only Admin of the branch he leaves: appoint another first.',
        lastAdminBlock: true,
      },
    ],
  },
  {
    key: 'C',
    title: 'Head Branch to a branch',
    hint: 'Leaves Head Branch for a branch',
    rows: [
      { who: 'Head Accountant', from: 'ACCOUNTANT', steps: [HM, HA, NEW_BM, NEW_BA], note: 'The new branch acknowledges the arrival.' },
      { who: 'Head Manager', from: 'MANAGER', steps: [HA, NEW_BA], note: 'The new Branch Admin acknowledges the arrival.' },
      {
        who: 'Head Admin',
        from: 'ADMIN',
        steps: [OTHER_HA, NEW_BA],
        note: 'Not allowed if he is the only Head Admin: Head Branch must always keep one. Appoint another Head Admin first.',
        lastAdminBlock: true,
      },
    ],
  },
  {
    key: 'D',
    title: 'A branch to Head Branch',
    hint: 'Promotion to Head Branch',
    rows: [
      { who: '→ Head Accountant', to: ['ACCOUNTANT'], steps: [HM, HA], note: 'Head Branch receives him, so Head Branch approves.' },
      { who: '→ Head Manager', to: ['MANAGER'], steps: [HA], note: 'Works for any jump, e.g. Branch Accountant straight to Head Manager.' },
      { who: '→ Head Admin', to: ['ADMIN'], steps: [HM, HA], note: 'A new Head Admin is always written to the audit log, and all head staff are notified.' },
    ],
  },
]

/** A role's word: ADMIN -> Admin. */
const WORD: Record<RoleCode, string> = { ADMIN: 'Admin', MANAGER: 'Manager', ACCOUNTANT: 'Accountant' }

/** A step's name in the tables, e.g. "Head Manager", "Branch Admin", "new Branch Manager", "Another Head Admin". */
export function stepLabel(s: StepDef, branchName?: (id: string | null) => string, own?: string | null, next?: string | null) {
  const role = WORD[s.code]
  if (s.place === 'head') return `${s.other ? 'Another ' : ''}Head ${role}`
  const id = s.place === 'new' ? next : own
  const where = branchName && id ? ` · ${branchName(id)}` : ''
  return s.place === 'new' && !where ? `new Branch ${role}` : `Branch ${role}${where}`
}

// #endregion

// #region Working out one change

/** A known role code, or null for a custom role. */
const asCode = (c: string | null): RoleCode | null => (c === 'ADMIN' || c === 'MANAGER' || c === 'ACCOUNTANT' ? c : null)

/** Which table a change belongs to. */
function tableOf(from: Spot, to: Spot): FlowTable['key'] {
  if (from.branchId === to.branchId) return from.branchId === null ? 'A1' : 'A2'
  if (from.branchId === null) return 'C'
  return to.branchId === null ? 'D' : 'B'
}

/** The place a step sits in: null = Head Branch, else a branch id. */
const stepSpot = (s: StepDef, own: string | null, next: string | null) =>
  s.place === 'head' ? null : s.place === 'new' ? next : own

/**
 * The expected approvers for one change, or null when nothing changes.
 * person: the user now; target: the role and place they get; requester: who asks;
 * adminsAtFrom: how many active Admins the place they leave has (rule 2), counting them.
 */
export function expectedChain(input: {
  person: Spot
  target: Spot
  requester: Spot
  adminsAtFrom: number
  branchName: (id: string | null) => string
}): ExpectedChain | null {
  const { person, target, requester, adminsAtFrom, branchName } = input
  if (person.code === target.code && person.branchId === target.branchId) return null
  const from = asCode(person.code)
  const to = asCode(target.code)
  const key = tableOf(person, target)
  const table = FLOW_TABLES.find((t) => t.key === key)!
  const tableName = table.title
  if (!from || !to) {
    return {
      table: tableName,
      steps: [],
      notes: ['A custom role is involved, so the server decides the approvers.'],
      blocked: null,
    }
  }
  const row = table.rows.find((r) => (!r.from || r.from === from) && (!r.to || r.to.includes(to)))
  if (!row) return { table: tableName, steps: [], notes: ['No agreed flow for this change; the server decides.'], blocked: null }

  const own = person.branchId
  const next = target.branchId
  const notes = [row.note]
  const blocked =
    row.lastAdminBlock && from === 'ADMIN' && adminsAtFrom <= 1
      ? `${own ? `${branchName(own)}` : 'Head Branch'} must always keep at least one Admin, and this user is the only one. Appoint another Admin there first.`
      : null

  const sameAs = (s: StepDef, who: Spot) => !s.other && s.code === who.code && stepSpot(s, own, next) === who.branchId
  // rule 1a: the person never approves; rule 1b: the requester is skipped unless no one else is left
  const withoutPerson = row.steps.filter((s) => !sameAs(s, person))
  if (withoutPerson.length < row.steps.length) notes.push('The person being changed never approves their own change, so their step passes to the next person up.')
  let steps = withoutPerson.filter((s) => !sameAs(s, requester))
  if (steps.length < withoutPerson.length) notes.push('You asked for this change, so your own step is skipped and someone else approves it.')
  if (steps.length === 0 && withoutPerson.length > 0) {
    steps = withoutPerson
    notes.push('No one else can approve this, so you approve it alone. This is written to the audit log.')
  }
  // rule 4: the branch being left only gets a notice
  if (own && own !== next) notes.push(`${branchName(own)}'s Branch Admin is told this user is leaving. It is only a notice; they cannot block it.`)
  if (to === 'ADMIN' && next === null) notes.push('A new Head Admin is always written to the audit log, and all head staff are notified.')

  return { table: tableName, steps: steps.map((s) => ({ label: stepLabel(s, branchName, own, next) })), notes, blocked }
}

// #endregion
