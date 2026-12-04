import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, Ban, CheckCircle2, ChevronLeft, Download, KeyRound, Loader2, Mail, RefreshCw,
  Search, Send, Shield, ShieldCheck, Upload, Users, X,
} from 'lucide-react'
import {
  ADMIN_EMAIL_HINT, listCustomers, listEmailLogs, listTemplates, saveTemplate, sendCampaign,
  sendPasswordReset, toggleBlock, type AdminCustomer, type EmailLog, type EmailTemplate,
} from '../data/adminService'
import { getValidSession } from '../data/authService'
import { signOutUser } from '../data/authService'

type Tab = 'customers' | 'campaigns' | 'logs'
type Group = 'all' | 'free' | 'paid' | 'blocked'

const providerLabel = (provider: string) => {
  if (provider === 'google') return 'Google / Gmail'
  if (provider === 'phone') return 'Phone OTP'
  return 'Email + Password'
}

const paidPlans = new Set(['basic', 'premium', 'ultra', 'enterprise', 'starter', 'pro'])
const money = (value: string) => (value ? new Date(value).toLocaleString() : '—')

export default function AdminConsolePage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('customers')
  const [owner, setOwner] = useState('')
  const [customers, setCustomers] = useState<AdminCustomer[]>([])
  const [logs, setLogs] = useState<EmailLog[]>([])
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<Group>('all')
  const [busy, setBusy] = useState('')
  const [credentialFor, setCredentialFor] = useState<AdminCustomer | null>(null)

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await listCustomers()
      setCustomers(result.customers)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not load customers.'
      // The server rejects non-owner tokens; send those visitors to their dashboard.
      if (message.toLowerCase().includes('owner')) {
        navigate('/dashboard', { replace: true })
        return
      }
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [navigate])

  const loadLogs = useCallback(async () => {
    try {
      const result = await listEmailLogs()
      setLogs(result.logs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load email logs.')
    }
  }, [])

  const loadTemplates = useCallback(async () => {
    try {
      const result = await listTemplates()
      setTemplates(result.templates)
    } catch {
      /* templates are optional */
    }
  }, [])

  useEffect(() => {
    void (async () => {
      const session = await getValidSession()
      if (!session) {
        navigate('/?next=%2Fadmin', { replace: true })
        return
      }
      setOwner(session.user.email ?? '')
      if (ADMIN_EMAIL_HINT && session.user.email?.toLowerCase() !== ADMIN_EMAIL_HINT) {
        navigate('/dashboard', { replace: true })
        return
      }
      await loadCustomers()
      await Promise.all([loadLogs(), loadTemplates()])
    })()
  }, [navigate, loadCustomers, loadLogs, loadTemplates])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return customers.filter(customer => {
      const matchesGroup =
        group === 'all'
        || (group === 'blocked' && customer.isBlocked)
        || (group === 'paid' && paidPlans.has(customer.plan) && !customer.isBlocked)
        || (group === 'free' && !paidPlans.has(customer.plan) && !customer.isBlocked)
      if (!matchesGroup) return false
      if (!needle) return true
      return [customer.name, customer.email, customer.phone, customer.provider, customer.plan]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [customers, group, query])

  const block = async (customer: AdminCustomer) => {
    setBusy(customer.uid)
    setError('')
    try {
      const result = await toggleBlock(customer.uid, !customer.isBlocked)
      setNotice(result.message)
      await loadCustomers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update that account.')
    } finally {
      setBusy('')
    }
  }

  const reset = async (customer: AdminCustomer) => {
    setBusy(`reset-${customer.uid}`)
    setError('')
    try {
      const result = await sendPasswordReset(customer.email)
      setNotice(result.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="min-h-screen bg-navy-900 text-white">
      <header className="border-b border-glassborder">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-5 py-4">
          <button onClick={() => navigate('/dashboard')} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
            <ChevronLeft className="w-4 h-4" /> Dashboard
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg maroon-btn">
              <Shield className="h-4 w-4" />
            </div>
            <span className="font-bold">Owner Console</span>
          </div>
          <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-amber-300">
            {owner || 'owner'}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => { void loadCustomers(); void loadLogs() }} className="rounded-lg border border-glassborder px-3 py-1.5 text-[11px] font-semibold hover:bg-white/5 flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              onClick={() => { void signOutUser().then(() => navigate('/')) }}
              className="rounded-lg border border-glassborder px-3 py-1.5 text-[11px] font-semibold hover:bg-white/5"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-6">
        <div className="flex flex-wrap gap-2">
          {([
            { id: 'customers', label: 'Customers', icon: Users },
            { id: 'campaigns', label: 'Cold Email & Campaigns', icon: Mail },
            { id: 'logs', label: 'Delivery Logs', icon: CheckCircle2 },
          ] as const).map(item => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold ${tab === item.id ? 'border-maroon-600/50 bg-maroon-700/25 text-maroon-400' : 'border-glassborder text-slate-300 hover:bg-white/5'}`}
              >
                <Icon className="w-3.5 h-3.5" /> {item.label}
              </button>
            )
          })}
        </div>

        {(notice || error) && (
          <div className={`mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[11px] ${error ? 'border-red-500/40 bg-red-500/10 text-red-300' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'}`}>
            {error ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
            <span className="flex-1">{error || notice}</span>
            <button onClick={() => { setError(''); setNotice('') }} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}

        {tab === 'customers' && (
          <section className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-lg border border-glassborder bg-navy-950/60 px-3 py-2">
                <Search className="h-4 w-4 text-slate-500" />
                <input
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  placeholder="Search name, Gmail, phone or plan…"
                  className="flex-1 bg-transparent text-sm outline-none placeholder-slate-600"
                />
              </div>
              {(['all', 'free', 'paid', 'blocked'] as Group[]).map(value => (
                <button
                  key={value}
                  onClick={() => setGroup(value)}
                  className={`rounded-lg border px-3 py-2 text-[11px] font-semibold capitalize ${group === value ? 'border-maroon-600/50 bg-maroon-700/20 text-white' : 'border-glassborder text-slate-300 hover:bg-white/5'}`}
                >
                  {value === 'all' ? 'All users' : `${value} users`}
                </button>
              ))}
              <span className="text-[11px] text-slate-500">{filtered.length} shown · {customers.length} total</span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-glassborder">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="bg-navy-950/60 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Login method</th>
                    <th className="p-3">Plan</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Joined</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr><td colSpan={7} className="p-6 text-center text-slate-400"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>
                  )}
                  {!loading && filtered.length === 0 && (
                    <tr><td colSpan={7} className="p-6 text-center text-slate-500">No customers match this filter.</td></tr>
                  )}
                  {filtered.map(customer => (
                    <tr key={customer.uid} className="border-t border-glassborder">
                      <td className="p-3">
                        <div className="font-semibold">{customer.name}</div>
                        <div className="text-[11px] text-slate-400">{customer.email || '—'}</div>
                      </td>
                      <td className="p-3 text-slate-300">{customer.phone || '—'}</td>
                      <td className="p-3 text-slate-300">{providerLabel(customer.provider)}</td>
                      <td className="p-3">
                        <span className="rounded-full border border-glassborder px-2 py-0.5 text-[10px] font-semibold capitalize">{customer.plan}</span>
                      </td>
                      <td className="p-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${customer.isBlocked ? 'bg-red-500/15 text-red-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                          {customer.isBlocked ? 'Blocked' : 'Active'}
                        </span>
                      </td>
                      <td className="p-3 text-[11px] text-slate-400">{money(customer.createdAt)}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button onClick={() => setCredentialFor(customer)} className="flex items-center gap-1 rounded-lg border border-glassborder px-2 py-1 text-[10px] font-semibold hover:bg-white/5">
                            <KeyRound className="h-3 w-3" /> Show credentials
                          </button>
                          <button
                            onClick={() => { void reset(customer) }}
                            disabled={!customer.email || busy === `reset-${customer.uid}`}
                            className="flex items-center gap-1 rounded-lg border border-glassborder px-2 py-1 text-[10px] font-semibold hover:bg-white/5 disabled:opacity-50"
                          >
                            <Mail className="h-3 w-3" /> Reset
                          </button>
                          <button
                            onClick={() => { void block(customer) }}
                            disabled={busy === customer.uid}
                            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${customer.isBlocked ? 'border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10' : 'border border-red-500/40 text-red-300 hover:bg-red-500/10'} disabled:opacity-50`}
                          >
                            {busy === customer.uid ? <Loader2 className="h-3 w-3 animate-spin" /> : customer.isBlocked ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                            {customer.isBlocked ? 'Unblock' : 'Block'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'campaigns' && (
          <CampaignComposer
            customers={customers}
            templates={templates}
            onSent={() => { void loadLogs() }}
            onTemplatesChanged={() => { void loadTemplates() }}
            notify={message => setNotice(message)}
            fail={message => setError(message)}
          />
        )}

        {tab === 'logs' && (
          <section className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
              <span className="rounded-lg border border-glassborder px-3 py-1.5">Total {logs.length}</span>
              <span className="rounded-lg border border-emerald-500/40 px-3 py-1.5 text-emerald-300">Sent {logs.filter(log => log.status === 'sent').length}</span>
              <span className="rounded-lg border border-red-500/40 px-3 py-1.5 text-red-300">Failed {logs.filter(log => log.status === 'failed').length}</span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-glassborder">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="bg-navy-950/60 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr><th className="p-3">Recipient</th><th className="p-3">Subject</th><th className="p-3">Status</th><th className="p-3">When</th><th className="p-3">Error</th></tr>
                </thead>
                <tbody>
                  {logs.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No emails sent yet.</td></tr>}
                  {logs.map(log => (
                    <tr key={log.id} className="border-t border-glassborder">
                      <td className="p-3">{log.email}<div className="text-[10px] text-slate-500">{log.name}</div></td>
                      <td className="p-3 text-slate-300">{log.subject}</td>
                      <td className="p-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${log.status === 'sent' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>{log.status}</span>
                      </td>
                      <td className="p-3 text-[11px] text-slate-400">{money(log.sentAt)}</td>
                      <td className="p-3 text-[11px] text-red-300">{log.error || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {credentialFor && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" onClick={() => setCredentialFor(null)}>
          <div className="w-full max-w-md rounded-2xl border border-glassborder bg-navy-800 p-5" onClick={event => event.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4 text-maroon-500" /> Login credentials</div>
              <button onClick={() => setCredentialFor(null)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-3"><span className="text-slate-500">Name</span><span>{credentialFor.name}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Email</span><span>{credentialFor.email || '—'}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Phone</span><span>{credentialFor.phone || '—'}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Method</span><span>{providerLabel(credentialFor.provider)}</span></div>
              <div className="rounded-lg border border-glassborder bg-navy-900/60 p-3 text-[11px] text-slate-400">
                {credentialFor.provider === 'password'
                  ? 'Passwords are stored only as Firebase hashes and cannot be read — by design, so a breach of the console cannot expose customer passwords. Use “Send Password Reset” to give this customer access again.'
                  : `${providerLabel(credentialFor.provider)} — this account signs in without a SafeDropship password.`}
              </div>
              <button
                onClick={() => { void reset(credentialFor); setCredentialFor(null) }}
                className="w-full rounded-lg maroon-btn py-2.5 text-xs font-bold text-white"
              >
                Send password reset email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function CampaignComposer({
  customers, templates, onSent, onTemplatesChanged, notify, fail,
}: {
  customers: AdminCustomer[]
  templates: EmailTemplate[]
  onSent: () => void
  onTemplatesChanged: () => void
  notify: (message: string) => void
  fail: (message: string) => void
}) {
  const [mode, setMode] = useState<'customers' | 'group' | 'custom'>('customers')
  const [group, setGroup] = useState<Group>('all')
  const [selected, setSelected] = useState<string[]>([])
  const [customList, setCustomList] = useState('')
  const [subject, setSubject] = useState('')
  const [html, setHtml] = useState('')
  const [templateName, setTemplateName] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState('')

  const recipients = useMemo(() => {
    if (mode === 'customers') {
      return customers.filter(customer => selected.includes(customer.uid)).map(customer => ({ email: customer.email, name: customer.name }))
    }
    if (mode === 'group') {
      return customers
        .filter(customer => group === 'all'
          || (group === 'blocked' && customer.isBlocked)
          || (group === 'paid' && paidPlans.has(customer.plan) && !customer.isBlocked)
          || (group === 'free' && !paidPlans.has(customer.plan) && !customer.isBlocked))
        .map(customer => ({ email: customer.email, name: customer.name }))
    }
    return customList
      .split(/[\n,;]+/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const [email, name] = line.split(/[,\t]/).map(part => part.trim())
        return { email: email ?? '', name: name ?? '' }
      })
      .filter(entry => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(entry.email))
  }, [mode, customers, selected, group, customList])

  const readCsv = async (file: File) => {
    const text = await file.text()
    const rows = text.split(/\r?\n/).slice(1)
    setCustomList(rows.filter(Boolean).join('\n'))
    notify(`Loaded ${rows.filter(Boolean).length} addresses from ${file.name}`)
  }

  const send = async () => {
    if (!subject.trim() || !html.trim()) { fail('Add a subject and a body first.'); return }
    if (!recipients.length) { fail('No valid recipients selected.'); return }
    setSending(true)
    setResult('')
    try {
      const summary = await sendCampaign({ subject, html, recipients, templateName })
      setResult(`Sent ${summary.sent} via ${summary.provider}${summary.failed ? ` · ${summary.failed} failed` : ''}.`)
      onSent()
    } catch (error) {
      fail(error instanceof Error ? error.message : 'The campaign could not be sent.')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <div className="rounded-xl border border-glassborder bg-navy-900/50 p-4">
        <div className="text-sm font-semibold">Recipients</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(['customers', 'group', 'custom'] as const).map(value => (
            <button
              key={value}
              onClick={() => setMode(value)}
              className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold ${mode === value ? 'border-maroon-600/50 bg-maroon-700/20 text-white' : 'border-glassborder text-slate-300'}`}
            >
              {value === 'customers' ? 'Pick customers' : value === 'group' ? 'Bulk group' : 'Cold list / CSV'}
            </button>
          ))}
        </div>

        {mode === 'customers' && (
          <div className="mt-3 max-h-56 space-y-1 overflow-y-auto rounded-lg border border-glassborder p-2">
            {customers.length === 0 && <div className="p-2 text-[11px] text-slate-500">No customers loaded.</div>}
            {customers.map(customer => (
              <label key={customer.uid} className="flex items-center gap-2 rounded px-1.5 py-1 text-[11px] hover:bg-white/5">
                <input
                  type="checkbox"
                  checked={selected.includes(customer.uid)}
                  onChange={() => setSelected(prev => prev.includes(customer.uid) ? prev.filter(id => id !== customer.uid) : [...prev, customer.uid])}
                />
                <span className="flex-1 truncate">{customer.name} · {customer.email}</span>
                <span className="text-[9px] text-slate-500">{customer.plan}</span>
              </label>
            ))}
          </div>
        )}

        {mode === 'group' && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(['all', 'free', 'paid', 'blocked'] as Group[]).map(value => (
              <button
                key={value}
                onClick={() => setGroup(value)}
                className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold capitalize ${group === value ? 'border-maroon-600/50 bg-maroon-700/20' : 'border-glassborder text-slate-300'}`}
              >
                {value} users
              </button>
            ))}
          </div>
        )}

        {mode === 'custom' && (
          <div className="mt-3 space-y-2">
            <textarea
              value={customList}
              onChange={event => setCustomList(event.target.value)}
              rows={5}
              placeholder={'cold@lead.com, Jane\nanother@lead.com, Alex'}
              className="w-full rounded-lg border border-glassborder bg-navy-950/70 px-3 py-2 text-[11px] outline-none"
            />
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-glassborder px-2.5 py-1.5 text-[10px] font-semibold hover:bg-white/5">
              <Upload className="h-3 w-3" /> Upload CSV (email,name)
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) void readCsv(file) }} />
            </label>
          </div>
        )}

        <div className="mt-3 text-[11px] text-slate-400">
          {recipients.length} recipient{recipients.length === 1 ? '' : 's'} ready · sent in batches of 10 with a pause to protect deliverability.
        </div>
      </div>

      <div className="rounded-xl border border-glassborder bg-navy-900/50 p-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">Composer</div>
          <span className="text-[10px] text-slate-500">Tags: {'{{name}}'} · {'{{email}}'}</span>
        </div>

        {templates.length > 0 && (
          <select
            onChange={event => {
              const template = templates.find(item => item.id === event.target.value)
              if (!template) return
              setSubject(template.subject)
              setHtml(template.html)
              setTemplateName(template.name)
            }}
            defaultValue=""
            className="mt-2 w-full rounded-lg border border-glassborder bg-navy-950/70 px-3 py-2 text-[11px] outline-none"
          >
            <option value="" className="bg-navy-900">Load a saved template…</option>
            {templates.map(template => <option key={template.id} value={template.id} className="bg-navy-900">{template.name}</option>)}
          </select>
        )}

        <input
          value={subject}
          onChange={event => setSubject(event.target.value)}
          placeholder="Subject line"
          className="mt-2 w-full rounded-lg border border-glassborder bg-navy-950/70 px-3 py-2 text-sm outline-none"
        />
        <textarea
          value={html}
          onChange={event => setHtml(event.target.value)}
          rows={9}
          placeholder={'<p>Hi {{name}},</p>\n<p>…</p>'}
          className="mt-2 w-full rounded-lg border border-glassborder bg-navy-950/70 px-3 py-2 font-mono text-[11px] outline-none"
        />

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            value={templateName}
            onChange={event => setTemplateName(event.target.value)}
            placeholder="Template name"
            className="flex-1 min-w-[140px] rounded-lg border border-glassborder bg-navy-950/70 px-3 py-2 text-[11px] outline-none"
          />
          <button
            onClick={() => {
              if (!templateName.trim() || !subject.trim() || !html.trim()) { fail('Name, subject and body are needed to save a template.'); return }
              void saveTemplate({ name: templateName, subject, html })
                .then(() => { notify('Template saved.'); onTemplatesChanged() })
                .catch(error => fail(error instanceof Error ? error.message : 'Template could not be saved.'))
            }}
            className="rounded-lg border border-glassborder px-3 py-2 text-[11px] font-semibold hover:bg-white/5"
          >
            Save template
          </button>
          <button
            onClick={() => { void send() }}
            disabled={sending}
            className="flex items-center gap-1.5 rounded-lg maroon-btn px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {sending ? 'Sending…' : `Send to ${recipients.length}`}
          </button>
        </div>

        {result && <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-300"><ShieldCheck className="h-3.5 w-3.5" /> {result}</div>}
        <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500">
          <Download className="h-3 w-3" /> Every send is logged per recipient in Delivery Logs.
        </div>
      </div>
    </section>
  )
}
