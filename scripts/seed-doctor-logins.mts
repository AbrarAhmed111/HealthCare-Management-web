// Creates a staff login for every doctor in the database, so each doctor can
// sign in at /staff/login and land on their own "My day" page. Accounts get the
// `doctor` role linked to their doctor profile (needs migration
// 20261202000000_doctor_role.sql) and a shared test password. Safe to re-run:
// existing users get their password reset and their staff row updated.
//
// Run:   npm run db:doctor-logins
//
// Email: <first name>@asterhealth.com   e.g. Dr. Kamran Javed -> kamran@asterhealth.com
// Password: test1234 (test only; never use these accounts in production)
import { createClient } from '@supabase/supabase-js'

const DOMAIN = 'asterhealth.com'
const PASSWORD = 'test1234'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env).')
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

const { data: doctors, error: docErr } = await sb.from('doctors').select('id, name').order('name')
if (docErr) throw new Error(`load doctors: ${docErr.message}`)

const { data: userList, error: listErr } = await sb.auth.admin.listUsers({ perPage: 1000 })
if (listErr) throw new Error(`list users: ${listErr.message}`)

const used = new Set<string>()
for (const doc of doctors) {
  const parts = doc.name.replace(/^Dr\.?\s+/i, '').toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean)
  let local = parts[0]
  if (used.has(local)) local = parts.join('.')
  used.add(local)
  const email = `${local}@${DOMAIN}`

  let user = userList.users.find(u => u.email === email)
  if (user) {
    const { error } = await sb.auth.admin.updateUserById(user.id, { password: PASSWORD, email_confirm: true })
    if (error) throw new Error(`update ${email}: ${error.message}`)
  } else {
    const { data, error } = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: doc.name } })
    if (error) throw new Error(`create ${email}: ${error.message}`)
    user = data.user
  }

  const { error } = await sb.from('staff').upsert({ id: user.id, full_name: doc.name, email, role: 'doctor', doctor_id: doc.id, active: true })
  if (error) throw new Error(`upsert staff ${email}: ${error.message}`)
  console.log(`  ${doc.name.padEnd(22)} ${email}`)
}
console.log(`Done. Password for all: ${PASSWORD}`)
