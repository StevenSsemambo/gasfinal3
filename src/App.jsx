import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from './supabase.js'

// ─── Safety rules engine ───────────────────────────────────────────────────
const getRecommendations = (severity, level) => {
  if (severity === 'high') return [
    { icon: '🚨', text: 'EVACUATE the area immediately', urgent: true },
    { icon: '⚡', text: 'Cut all electrical power at the mains', urgent: true },
    { icon: '🚫', text: 'Do NOT operate any switches or appliances', urgent: true },
    { icon: '📞', text: 'Call emergency services: 112 / 999', urgent: false },
    { icon: '🪟', text: 'Open windows and doors if safe to do so', urgent: false },
    { icon: '🔥', text: 'Eliminate ALL ignition sources nearby', urgent: false },
  ]
  if (severity === 'low') return [
    { icon: '⚠️', text: 'Ventilate the area — open windows now', urgent: true },
    { icon: '🔍', text: 'Inspect cylinder valve and pipe connections', urgent: false },
    { icon: '🚭', text: 'No open flames or smoking in the area', urgent: false },
    { icon: '👁️', text: 'Monitor sensor readings closely', urgent: false },
  ]
  if (level < 20) return [
    { icon: '📦', text: 'Cylinder critically low — arrange replacement', urgent: true },
    { icon: '📋', text: 'Contact your gas supplier today', urgent: false },
  ]
  if (level < 40) return [
    { icon: '📦', text: 'Cylinder below 40% — schedule a refill soon', urgent: false },
    { icon: '📊', text: 'Track usage patterns in the Analytics tab', urgent: false },
  ]
  return [
    { icon: '✅', text: 'System operating normally', urgent: false },
    { icon: '📊', text: 'All sensor readings within safe thresholds', urgent: false },
  ]
}

// ─── Color tokens ──────────────────────────────────────────────────────────
const C = {
  safe:  { main: '#00b87a', dim: 'rgba(0,184,122,0.10)',   border: 'rgba(0,184,122,0.28)',  glow: '0 0 0 3px rgba(0,184,122,0.18)' },
  low:   { main: '#e07b00', dim: 'rgba(224,123,0,0.10)',   border: 'rgba(224,123,0,0.28)',  glow: '0 0 0 3px rgba(224,123,0,0.18)' },
  high:  { main: '#e0284a', dim: 'rgba(224,40,74,0.10)',   border: 'rgba(224,40,74,0.28)',  glow: '0 0 0 3px rgba(224,40,74,0.22)' },
}
const levelColor = l => l < 20 ? C.high : l < 40 ? C.low : C.safe
const isConfigured = () => !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)

// ─── Demo data ─────────────────────────────────────────────────────────────
let demoIdx = 0
const demoSevs = ['safe','safe','safe','safe','safe','low','safe','safe','safe','high','safe','safe','safe','safe']
const genDemoLevel = prev => Math.max(5, Math.min(100, (prev ?? 72) + (Math.random() - 0.48) * 1.5))

// ─── Helpers ───────────────────────────────────────────────────────────────
const fmtTime = d => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const fmtDate = d => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' })

// ═══════════════════════════════════════════════════════════════════════════
// UI PRIMITIVES
// ═══════════════════════════════════════════════════════════════════════════

function StatusDot({ online, color }) {
  const c = color || (online ? '#00b87a' : '#e0284a')
  return (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: c, flexShrink: 0,
      animation: online ? 'pulseGreen 2.5s ease infinite' : 'pulseRed 1.5s ease infinite',
    }} />
  )
}

function Chip({ label, color, bg, border, size = 11 }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '3px 10px', borderRadius: 20,
      background: bg || 'var(--surface3)',
      border: `1px solid ${border || 'var(--border)'}`,
      fontFamily: 'var(--font-mono)', fontSize: size, fontWeight: 600,
      color: color || 'var(--text-2)', letterSpacing: '0.04em', whiteSpace: 'nowrap',
    }}>{label}</span>
  )
}

function Card({ children, style, accent, highlight }) {
  return (
    <div style={{
      background: 'var(--surface)',
      border: `1px solid ${highlight ? accent + '50' : 'var(--border)'}`,
      borderRadius: 'var(--r)', padding: '20px',
      boxShadow: highlight
        ? `var(--shadow), 0 0 0 3px ${accent}22`
        : 'var(--shadow)',
      transition: 'all 0.3s',
      ...style,
    }}>{children}</div>
  )
}

function SectionTitle({ children, style }) {
  return (
    <div style={{
      fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
      color: 'var(--text-3)', letterSpacing: '0.13em', textTransform: 'uppercase',
      marginBottom: 14, ...style,
    }}>{children}</div>
  )
}

// ── Toggle Switch ──────────────────────────────────────────────────────────
function Toggle({ on, onChange, label, sublabel, color = '#2563eb' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>{label}</div>
        {sublabel && <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>{sublabel}</div>}
      </div>
      <button
        onClick={() => onChange(!on)}
        aria-pressed={on}
        style={{
          width: 48, height: 26, borderRadius: 13, flexShrink: 0,
          background: on ? color : '#d1d9e6',
          transition: 'background 0.25s',
          position: 'relative', border: 'none', cursor: 'pointer',
          boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.15)',
        }}>
        <span style={{
          position: 'absolute', top: 3, left: on ? 25 : 3,
          width: 20, height: 20, borderRadius: '50%',
          background: '#fff', transition: 'left 0.25s',
          boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
        }} />
      </button>
    </div>
  )
}

// ── Arc Gauge ──────────────────────────────────────────────────────────────
function ArcGauge({ value, color, size = 156 }) {
  const r = size * 0.38, cx = size / 2, cy = size / 2
  const startAngle = -210, totalArc = 240
  const valueArc = (value / 100) * totalArc
  const toRad = a => (a * Math.PI) / 180
  const arcPath = (sa, ea) => {
    const x1 = cx + r * Math.cos(toRad(sa)), y1 = cy + r * Math.sin(toRad(sa))
    const x2 = cx + r * Math.cos(toRad(ea)), y2 = cy + r * Math.sin(toRad(ea))
    const lg = Math.abs(ea - sa) > 180 ? 1 : 0
    return `M ${x1} ${y1} A ${r} ${r} 0 ${lg} 1 ${x2} ${y2}`
  }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible' }}>
      <path d={arcPath(startAngle, startAngle + totalArc)} fill="none"
        stroke="rgba(0,0,0,0.07)" strokeWidth={size * 0.07} strokeLinecap="round" />
      <path d={arcPath(startAngle, startAngle + valueArc)} fill="none"
        stroke={color} strokeWidth={size * 0.07} strokeLinecap="round"
        style={{ transition: 'all 0.8s cubic-bezier(.4,0,.2,1)' }} />
      <text x={cx} y={cy - 2} textAnchor="middle" fill={color}
        style={{ fontFamily: "'Syne',sans-serif", fontSize: size * 0.22, fontWeight: 800, transition: 'fill 0.4s' }}>
        {Math.round(value)}%
      </text>
      <text x={cx} y={cy + size * 0.13} textAnchor="middle" fill="var(--text-3)"
        style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: size * 0.073, letterSpacing: '0.1em' }}>
        GAS LEVEL
      </text>
    </svg>
  )
}

// ── Sparkline ──────────────────────────────────────────────────────────────
function Sparkline({ data, color, height = 40 }) {
  if (!data || data.length < 2) return null
  const w = 200, h = height, p = 4
  const min = Math.min(...data), max = Math.max(...data), range = max - min || 1
  const pts = data.map((v, i) => [p + (i / (data.length - 1)) * (w - p * 2), h - p - ((v - min) / range) * (h - p * 2)])
  const line = pts.map(p => p.join(',')).join(' ')
  const area = `M${p},${h} L${pts.map(p => p.join(',')).join(' L')} L${w - p},${h} Z`
  const id = `sg${color.replace(/[^a-z0-9]/gi, '')}`
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.8"
        strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

// ── Bar Chart ──────────────────────────────────────────────────────────────
function BarChart({ data, color }) {
  if (!data || data.length === 0) return (
    <div style={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>No data yet</div>
  )
  const max = Math.max(...data.map(d => d.value), 1)
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 80 }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
          <div style={{
            width: '100%', borderRadius: '3px 3px 0 0',
            height: `${(d.value / max) * 64}px`, minHeight: d.value > 0 ? 3 : 0,
            background: color, opacity: d.value > 0 ? 1 : 0.12,
            transition: 'height 0.6s cubic-bezier(.4,0,.2,1)',
          }} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-3)' }}>{d.label}</span>
        </div>
      ))}
    </div>
  )
}

// ── Recommendations Modal / Popup ──────────────────────────────────────────
function RecsModal({ severity, level, onDismiss }) {
  const rules = getRecommendations(severity, level)
  const sc = C[severity] || C.safe
  const title = severity === 'high' ? '🚨 CRITICAL LEAK — Action Required'
              : severity === 'low'  ? '⚠️ Gas Leak Detected'
              : level < 20         ? '📦 Cylinder Critically Low'
              : '📦 Low Cylinder Level'
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 900,
      background: 'rgba(15,22,35,0.55)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <div style={{
        background: 'var(--surface)', borderRadius: 18,
        border: `2px solid ${sc.border}`,
        boxShadow: `var(--shadow-lg), 0 0 0 4px ${sc.dim}`,
        padding: 24, maxWidth: 480, width: '100%',
        animation: 'modalIn 0.3s cubic-bezier(.34,1.56,.64,1)',
        maxHeight: '90vh', overflowY: 'auto',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, gap: 12 }}>
          <div>
            <div style={{ fontFamily: 'var(--font-disp)', fontSize: 17, fontWeight: 800, color: sc.main, lineHeight: 1.2 }}>{title}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-3)', marginTop: 6, letterSpacing: '0.08em' }}>
              FOLLOW THESE STEPS IMMEDIATELY
            </div>
          </div>
          <button onClick={onDismiss} style={{
            width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
            background: 'var(--surface3)', color: 'var(--text-2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 16, fontWeight: 700,
          }}>×</button>
        </div>

        {/* Steps */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
          {rules.map((r, i) => (
            <div key={i} style={{
              padding: '12px 14px', borderRadius: 10,
              background: r.urgent ? sc.dim : 'var(--surface2)',
              border: `1px solid ${r.urgent ? sc.border : 'var(--border)'}`,
              display: 'flex', alignItems: 'center', gap: 12,
            }}>
              <span style={{ fontSize: 20, flexShrink: 0 }}>{r.icon}</span>
              <span style={{
                fontFamily: 'var(--font-body)', fontSize: 14, lineHeight: '1.45',
                color: r.urgent ? sc.main : 'var(--text-1)',
                fontWeight: r.urgent ? 700 : 500,
              }}>{r.text}</span>
            </div>
          ))}
        </div>

        {/* Dismiss button */}
        <button onClick={onDismiss} style={{
          width: '100%', padding: '13px', borderRadius: 10,
          background: sc.main, color: '#fff',
          fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 700,
          boxShadow: `0 4px 16px ${sc.dim}`,
        }}>
          I Understand — Dismiss
        </button>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════════════════
export default function App() {
  const [tab, setTab]                   = useState('dashboard')
  const [gasLevel, setGasLevel]         = useState(72)
  const [levelHistory, setLevelHistory] = useState([72])
  const [severity, setSeverity]         = useState('safe')
  const [connected, setConnected]       = useState(false)
  const [lastSeen, setLastSeen]         = useState(new Date())
  const [alarmActive, setAlarmActive]   = useState(false)   // persistent until dismissed
  const [showRecsModal, setShowRecsModal] = useState(false) // popup on any screen
  const [modalSeverity, setModalSeverity] = useState('safe')
  const [alerts, setAlerts]             = useState([])
  const [totalLeaks, setTotalLeaks]     = useState(0)
  const [weeklyLeaks, setWeeklyLeaks]   = useState([])
  const [weeklyUsage, setWeeklyUsage]   = useState([])
  const [loaded, setLoaded]             = useState(false)
  const [sensorMuted, setSensorMuted]   = useState(false)   // cooking mode toggle
  const [demoMode]                      = useState(!isConfigured())
  const audioCtx      = useRef(null)
  const alarmTimer    = useRef(null)
  const sensorMutedRef = useRef(sensorMuted)
  const alarmActiveRef = useRef(false)

  // Keep refs in sync so interval callbacks always see current values
  useEffect(() => { sensorMutedRef.current = sensorMuted }, [sensorMuted])

  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']

  // ── Sound ─────────────────────────────────────────────────────────────
  const playAlarm = useCallback(() => {
    if (sensorMutedRef.current) return
    try {
      // Resume context if suspended (browser autoplay policy)
      if (!audioCtx.current) audioCtx.current = new (window.AudioContext || window.webkitAudioContext)()
      const ctx = audioCtx.current
      if (ctx.state === 'suspended') ctx.resume()
      // Two-tone urgent beep pattern: high-low-high-low
      [[960, 0], [660, 0.25], [960, 0.50], [660, 0.75]].forEach(([freq, t]) => {
        const osc  = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.type = 'sawtooth'
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0, ctx.currentTime + t)
        gain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + t + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.23)
        osc.start(ctx.currentTime + t)
        osc.stop(ctx.currentTime + t + 0.25)
      })
    } catch (_) {}
  }, [])   // no deps — uses ref for sensorMuted

  const stopAlarm = useCallback(() => {
    clearInterval(alarmTimer.current)
    alarmTimer.current = null
    alarmActiveRef.current = false
  }, [])

  const startAlarm = useCallback(() => {
    if (alarmActiveRef.current) return   // already running
    alarmActiveRef.current = true
    playAlarm()
    alarmTimer.current = setInterval(playAlarm, 2800)
  }, [playAlarm])

  const dismissAlarm = useCallback(() => {
    setAlarmActive(false)
    setShowRecsModal(false)
    stopAlarm()
  }, [stopAlarm])

  // ── Handle incoming leakage event ──────────────────────────────────────
  const handleLeakEvent = useCallback((sev, id, ts) => {
    if (sensorMutedRef.current) return   // ignore when cooking mode on
    setSeverity(sev)
    setLastSeen(new Date(ts || Date.now()))
    if (sev !== 'safe') {
      const a = {
        id: id || Date.now(), severity: sev,
        time: fmtTime(ts || Date.now()), date: fmtDate(ts || Date.now()),
        msg: sev === 'high' ? 'CRITICAL gas leakage detected!' : 'Minor gas leakage detected',
      }
      setAlerts(p => [a, ...p.slice(0, 99)])
      setModalSeverity(sev)
      setShowRecsModal(true)
      if (sev === 'high') {
        setTotalLeaks(t => t + 1)
        setAlarmActive(true)
        startAlarm()   // starts repeating beep loop; idempotent
      }
    } else {
      setSeverity('safe')
    }
  }, [startAlarm])

  // ── Data init + Realtime ───────────────────────────────────────────────
  useEffect(() => {
    if (demoMode) {
      setTimeout(() => setLoaded(true), 280)
      const DD = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
      setWeeklyLeaks(DD.map((l,i) => ({ label: l, value: [0,2,1,0,3,0,1][i] })))
      setWeeklyUsage(DD.map((l,i) => ({ label: l, value: [68,65,63,61,58,55,72][i] })))
      setAlerts([
        { id:1, severity:'high', time:'10:24:15', date:'Jun 3', msg:'CRITICAL gas leakage detected!' },
        { id:2, severity:'low',  time:'08:12:03', date:'Jun 3', msg:'Minor gas leakage detected' },
        { id:3, severity:'low',  time:'22:05:41', date:'Jun 2', msg:'Minor gas leakage detected' },
      ])
      setTotalLeaks(7); setConnected(false)

      const iv = setInterval(() => {
        setGasLevel(prev => { const n = genDemoLevel(prev); setLevelHistory(h => [...h.slice(-59), n]); return n })
        const sev = demoSevs[demoIdx++ % demoSevs.length]
        setLastSeen(new Date())
        // Route all events through handleLeakEvent so the alarm fires correctly
        handleLeakEvent(sev, Date.now(), Date.now())
      }, 4000)
      return () => { clearInterval(iv); stopAlarm() }
    }

    // Real Supabase
    let levelCh, leakCh
    async function init() {
      const { data: lvls } = await supabase.from('gas_levels')
        .select('level_percent, created_at').order('created_at', { ascending: false }).limit(60)
      if (lvls?.length > 0) {
        const arr = lvls.map(r => r.level_percent).reverse()
        setGasLevel(arr[arr.length - 1]); setLevelHistory(arr)
        setLastSeen(new Date(lvls[0].created_at)); setConnected(true)
      }
      const { data: leaks } = await supabase.from('gas_leakages')
        .select('id, severity, ppm_approx, created_at').order('created_at', { ascending: false }).limit(100)
      if (leaks?.length > 0) {
        setSeverity(leaks[0].severity)
        setAlerts(leaks.map(r => ({
          id: r.id, severity: r.severity, ppm: r.ppm_approx,
          time: fmtTime(r.created_at), date: fmtDate(r.created_at),
          msg: r.severity === 'high' ? 'CRITICAL gas leakage detected!' : r.severity === 'low' ? 'Minor gas leakage detected' : 'System reading — safe',
        })))
        setTotalLeaks(leaks.filter(r => r.severity !== 'safe').length)
      }
      const sevenAgo = new Date(Date.now() - 7*86400000).toISOString()
      const { data: wL } = await supabase.from('gas_leakages').select('severity, created_at').gte('created_at', sevenAgo).neq('severity','safe')
      const lCounts = {}; DAYS.forEach(d => lCounts[d] = 0)
      ;(wL||[]).forEach(r => { const d = DAYS[new Date(r.created_at).getDay()]; lCounts[d]++ })
      setWeeklyLeaks(DAYS.map(d => ({ label: d.slice(0,3), value: lCounts[d] })))
      const { data: wLv } = await supabase.from('gas_levels').select('level_percent, created_at').gte('created_at', sevenAgo)
      const lSums = {}, lCnts = {}; DAYS.forEach(d => { lSums[d]=0; lCnts[d]=0 })
      ;(wLv||[]).forEach(r => { const d = DAYS[new Date(r.created_at).getDay()]; lSums[d]+=r.level_percent; lCnts[d]++ })
      setWeeklyUsage(DAYS.map(d => ({ label: d.slice(0,3), value: lCnts[d]>0 ? Math.round(lSums[d]/lCnts[d]) : 0 })))
      setLoaded(true)
    }
    init()
    levelCh = supabase.channel('rt-levels').on('postgres_changes',{ event:'INSERT', schema:'public', table:'gas_levels' }, p => {
      setGasLevel(p.new.level_percent); setLevelHistory(h => [...h.slice(-59), p.new.level_percent])
      setLastSeen(new Date(p.new.created_at)); setConnected(true)
    }).subscribe()
    leakCh = supabase.channel('rt-leakages').on('postgres_changes',{ event:'INSERT', schema:'public', table:'gas_leakages' }, p => {
      handleLeakEvent(p.new.severity, p.new.id, p.new.created_at); setConnected(true)
    }).subscribe()
    return () => { supabase.removeChannel(levelCh); supabase.removeChannel(leakCh); stopAlarm() }
  }, [demoMode, handleLeakEvent, stopAlarm])

  // ── Derived ────────────────────────────────────────────────────────────
  const sCol  = C[severity]
  const lCol  = levelColor(gasLevel)
  const estDays = Math.max(0, Math.ceil(gasLevel / 2.1))
  const nonSafeAlerts = alerts.filter(a => a.severity !== 'safe')

  const navItems = [
    { id:'dashboard', label:'Dashboard', icon:'⊞' },
    { id:'alerts',    label:'Alerts',    icon:'◉', badge: nonSafeAlerts.length },
    { id:'analytics', label:'Analytics', icon:'◎' },
    { id:'device',    label:'Device',    icon:'◇' },
  ]

  if (!loaded) return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:16, background:'var(--bg)' }}>
      <div style={{ width:36, height:36, border:'2.5px solid var(--border2)', borderTopColor:'#2563eb', borderRadius:'50%', animation:'spin 0.75s linear infinite' }} />
      <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-3)', letterSpacing:'0.1em' }}>LOADING</span>
    </div>
  )

  return (
    <div style={{ minHeight:'100vh', background:'var(--bg)' }}>

      {/* ── RECOMMENDATIONS MODAL (any screen) ────────────────── */}
      {showRecsModal && (
        <RecsModal
          severity={modalSeverity}
          level={gasLevel}
          onDismiss={dismissAlarm}
        />
      )}

      {/* ── HEADER ──────────────────────────────────────────────── */}
      <header style={{
        position:'sticky', top:0, zIndex:200,
        background:'rgba(240,244,248,0.92)', backdropFilter:'blur(16px)',
        borderBottom:'1px solid var(--border)',
        padding:'0 16px', height:56,
        display:'flex', alignItems:'center', justifyContent:'space-between', gap:8,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap:9, minWidth:0 }}>
          <div style={{
            width:32, height:32, borderRadius:9, flexShrink:0,
            background:'linear-gradient(135deg,#ff6b35,#e0284a)',
            display:'flex', alignItems:'center', justifyContent:'center', fontSize:16,
          }}>🔥</div>
          <div style={{ minWidth:0 }}>
            <div style={{ fontFamily:'var(--font-disp)', fontSize:16, fontWeight:800, lineHeight:1, letterSpacing:'-0.02em', whiteSpace:'nowrap' }}>
              GasWatch <span style={{ color:'#2563eb' }}>Pro</span>
            </div>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:8, color:'var(--text-3)', letterSpacing:'0.12em', marginTop:1 }}>
              {demoMode ? 'DEMO MODE' : 'LIVE · IOT'}
            </div>
          </div>
        </div>

        <div style={{ display:'flex', alignItems:'center', gap:6, flexShrink:0 }}>
          {/* Cooking Mode indicator in header */}
          {sensorMuted && (
            <div style={{ display:'flex', alignItems:'center', gap:5, padding:'3px 9px', borderRadius:20, background:'#fff3cd', border:'1px solid #f0c040' }}>
              <span style={{ fontSize:12 }}>🍳</span>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:9, color:'#b07800', fontWeight:600 }}>MUTED</span>
            </div>
          )}
          <div style={{ display:'flex', alignItems:'center', gap:5, padding:'3px 8px', borderRadius:20, background:'var(--surface)', border:'1px solid var(--border)' }}>
            <StatusDot online={connected} />
            <span style={{ fontFamily:'var(--font-mono)', fontSize:9, color: connected ? '#00b87a' : demoMode ? '#e07b00' : '#e0284a', fontWeight:600 }}>
              {connected ? 'ONLINE' : demoMode ? 'DEMO' : 'OFFLINE'}
            </span>
          </div>
          <Chip label={severity.toUpperCase()} color={sCol.main} border={sCol.border} bg={sCol.dim} />
        </div>
      </header>

      {/* ── PERSISTENT ALARM BANNER (until dismissed) ──────────── */}
      {alarmActive && (
        <div style={{
          position:'sticky', top:56, zIndex:190,
          background:'#fff0f2', borderBottom:'2px solid rgba(224,40,74,0.35)',
          padding:'11px 16px', display:'flex', alignItems:'center', justifyContent:'space-between', gap:10,
          animation:'shimmer 1s ease infinite',
        }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, minWidth:0 }}>
            <span style={{ fontSize:20, flexShrink:0 }}>🚨</span>
            <div style={{ minWidth:0 }}>
              <div style={{ fontFamily:'var(--font-disp)', fontWeight:800, color:'#e0284a', fontSize:13 }}>
                CRITICAL GAS LEAKAGE
              </div>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:10, color:'rgba(224,40,74,0.75)', marginTop:1 }}>
                Alarm active — must be manually dismissed
              </div>
            </div>
          </div>
          <button onClick={dismissAlarm} style={{
            padding:'7px 14px', borderRadius:8, fontSize:12, fontWeight:700, flexShrink:0,
            background:'#e0284a', color:'#fff', fontFamily:'var(--font-body)',
          }}>Dismiss</button>
        </div>
      )}

      {/* ── NAV TABS ────────────────────────────────────────────── */}
      <nav style={{
        background:'var(--surface)', borderBottom:'1px solid var(--border)',
        display:'flex', padding:'0 8px', overflowX:'auto', gap:0,
        WebkitOverflowScrolling:'touch', scrollbarWidth:'none',
      }}>
        {navItems.map(n => (
          <button key={n.id} onClick={() => setTab(n.id)} style={{
            padding:'13px 16px', fontSize:13, fontWeight:600,
            fontFamily:'var(--font-body)',
            color: tab===n.id ? '#2563eb' : 'var(--text-3)',
            borderBottom:`2px solid ${tab===n.id ? '#2563eb' : 'transparent'}`,
            borderRadius:0, whiteSpace:'nowrap',
            transition:'color 0.2s', display:'flex', alignItems:'center', gap:6,
          }}>
            {n.label}
            {n.badge > 0 && (
              <span style={{
                background:'#e0284a', color:'#fff', fontSize:9, fontWeight:700,
                borderRadius:10, padding:'1px 5px', fontFamily:'var(--font-mono)',
              }}>{n.badge > 99 ? '99+' : n.badge}</span>
            )}
          </button>
        ))}
      </nav>

      {/* ── MAIN CONTENT ────────────────────────────────────────── */}
      <main style={{ padding:'16px', maxWidth:960, margin:'0 auto' }} className="fade-up">

        {/* ════ DASHBOARD ════ */}
        {tab === 'dashboard' && (
          <>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(260px, 1fr))', gap:14, marginBottom:14 }}>

              {/* Cylinder Level */}
              <Card highlight={gasLevel < 40} accent={lCol.main} style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
                <SectionTitle>Cylinder Level · DYP-L06</SectionTitle>
                <ArcGauge value={gasLevel} color={lCol.main} size={148} />
                <div style={{ marginTop:10, textAlign:'center', width:'100%' }}>
                  <Chip label={gasLevel < 20 ? '⚠ Replace Now' : gasLevel < 40 ? '⚠ Plan Refill' : '✓ Sufficient'} color={lCol.main} border={lCol.border} bg={lCol.dim} />
                  <div style={{ marginTop:10 }}><Sparkline data={levelHistory} color={lCol.main} height={38} /></div>
                  <div style={{ fontFamily:'var(--font-mono)', fontSize:9, color:'var(--text-3)', marginTop:4, letterSpacing:'0.08em' }}>
                    LAST {Math.min(levelHistory.length,60)} READINGS
                  </div>
                </div>
              </Card>

              {/* Leakage Status */}
              <Card highlight={severity !== 'safe'} accent={sCol.main} style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:10 }}>
                <SectionTitle>Leakage Status · MQ6</SectionTitle>
                {sensorMuted && (
                  <div style={{ background:'#fff3cd', border:'1px solid #f0c040', borderRadius:8, padding:'6px 12px', marginBottom:4, textAlign:'center' }}>
                    <span style={{ fontFamily:'var(--font-mono)', fontSize:10, color:'#b07800', fontWeight:600 }}>🍳 COOKING MODE — SENSOR MUTED</span>
                  </div>
                )}
                <div style={{
                  width:80, height:80, borderRadius:'50%',
                  background: sensorMuted ? '#f5f7fa' : sCol.dim,
                  border:`2px solid ${sensorMuted ? 'var(--border)' : sCol.border}`,
                  display:'flex', alignItems:'center', justifyContent:'center', fontSize:34,
                  animation: !sensorMuted && severity==='high' ? 'pulseRed 1.2s ease infinite'
                           : !sensorMuted && severity==='safe' ? 'pulseGreen 3s ease infinite' : undefined,
                }}>
                  {sensorMuted ? '🍳' : severity==='high' ? '🚨' : severity==='low' ? '⚠️' : '✅'}
                </div>
                <div style={{ fontFamily:'var(--font-disp)', fontSize:22, fontWeight:800, color: sensorMuted ? 'var(--text-3)' : sCol.main, letterSpacing:'-0.02em' }}>
                  {sensorMuted ? 'MUTED' : severity==='high' ? 'CRITICAL' : severity==='low' ? 'LOW LEAK' : 'ALL SAFE'}
                </div>
                <Chip label={sensorMuted ? 'MUTED' : severity.toUpperCase()} color={sensorMuted ? 'var(--text-3)' : sCol.main} border={sensorMuted ? 'var(--border)' : sCol.border} bg={sensorMuted ? 'var(--surface3)' : sCol.dim} />
              </Card>

              {/* Quick Stats */}
              <Card>
                <SectionTitle>Quick Stats</SectionTitle>
                {[
                  { label:'Current Level',    val:`${Math.round(gasLevel)}%`, col:lCol.main },
                  { label:'Est. Days Left',   val:`~${estDays}d`,             col:'#2563eb' },
                  { label:'Total Leaks',      val:totalLeaks,                 col:'#e0284a' },
                  { label:'Last Reading',     val:lastSeen.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}), col:'var(--text-2)' },
                ].map((s,i,arr) => (
                  <div key={i} style={{
                    display:'flex', justifyContent:'space-between', alignItems:'center',
                    padding:'10px 0', borderBottom: i<arr.length-1 ? '1px solid var(--border)' : 'none',
                  }}>
                    <span style={{ fontFamily:'var(--font-body)', fontSize:13, color:'var(--text-2)' }}>{s.label}</span>
                    <span style={{ fontFamily:'var(--font-disp)', fontSize:19, fontWeight:800, color:s.col }}>{s.val}</span>
                  </div>
                ))}
              </Card>
            </div>

            {/* Safety Recs — always visible on dashboard */}
            <Card highlight={severity !== 'safe'} accent={sCol.main}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
                <SectionTitle style={{ marginBottom:0 }}>⚡ Safety Recommendations</SectionTitle>
                {severity !== 'safe' && (
                  <button onClick={() => { setModalSeverity(severity); setShowRecsModal(true) }}
                    style={{ padding:'5px 12px', borderRadius:8, fontSize:12, fontWeight:600, background:sCol.dim, color:sCol.main, border:`1px solid ${sCol.border}`, fontFamily:'var(--font-body)' }}>
                    View Full
                  </button>
                )}
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:8 }}>
                {getRecommendations(severity, gasLevel).map((r,i) => (
                  <div key={i} style={{
                    padding:'11px 13px', borderRadius:'var(--r-sm)',
                    background: r.urgent ? sCol.dim : 'var(--surface2)',
                    border:`1px solid ${r.urgent ? sCol.border : 'var(--border)'}`,
                    display:'flex', alignItems:'flex-start', gap:10,
                  }}>
                    <span style={{ fontSize:15, flexShrink:0 }}>{r.icon}</span>
                    <span style={{ fontFamily:'var(--font-body)', fontSize:13, lineHeight:'1.45', color: r.urgent ? sCol.main : 'var(--text-2)', fontWeight: r.urgent ? 600 : 400 }}>
                      {r.text}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}

        {/* ════ ALERTS ════ */}
        {tab === 'alerts' && (
          <Card>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:18 }}>
              <div>
                <SectionTitle>Alert History</SectionTitle>
                <div style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--text-3)' }}>
                  {nonSafeAlerts.length} event{nonSafeAlerts.length !== 1 ? 's' : ''} recorded
                </div>
              </div>
              <button onClick={() => setAlerts([])} style={{ padding:'6px 13px', borderRadius:8, fontSize:12, fontWeight:600, background:'var(--surface2)', border:'1px solid var(--border)', color:'var(--text-2)', fontFamily:'var(--font-body)' }}>
                Clear All
              </button>
            </div>
            {nonSafeAlerts.length === 0 ? (
              <div style={{ textAlign:'center', padding:'44px 20px', color:'var(--text-3)' }}>
                <div style={{ fontSize:34, marginBottom:10 }}>🛡️</div>
                <div style={{ fontFamily:'var(--font-body)', fontSize:14, fontWeight:500 }}>No leakage events recorded</div>
                <div style={{ fontFamily:'var(--font-mono)', fontSize:11, marginTop:4 }}>All readings are safe</div>
              </div>
            ) : nonSafeAlerts.map(a => {
              const ac = C[a.severity]
              return (
                <div key={a.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'13px 14px', borderRadius:'var(--r-sm)', marginBottom:8, background:ac.dim, border:`1px solid ${ac.border}` }}>
                  <div style={{ display:'flex', alignItems:'center', gap:11, minWidth:0 }}>
                    <span style={{ fontSize:18, flexShrink:0 }}>{a.severity==='high' ? '🚨' : '⚠️'}</span>
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontFamily:'var(--font-body)', fontSize:13, fontWeight:600, color:ac.main }}>{a.msg}</div>
                      <div style={{ fontFamily:'var(--font-mono)', fontSize:10, color:'var(--text-3)', marginTop:2 }}>
                        {a.date} · {a.time}{a.ppm ? ` · ~${a.ppm} ppm` : ''}
                      </div>
                    </div>
                  </div>
                  <Chip label={a.severity.toUpperCase()} color={ac.main} border={ac.border} bg={ac.dim} />
                </div>
              )
            })}
          </Card>
        )}

        {/* ════ ANALYTICS ════ */}
        {tab === 'analytics' && (
          <>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(260px, 1fr))', gap:14, marginBottom:14 }}>
              <Card>
                <SectionTitle>Weekly Gas Usage (avg %)</SectionTitle>
                <BarChart data={weeklyUsage} color="#2563eb" />
                <div style={{ marginTop:8, fontFamily:'var(--font-mono)', fontSize:10, color:'var(--text-3)' }}>
                  Est. {estDays} days remaining
                </div>
              </Card>
              <Card>
                <SectionTitle>Weekly Leak Events</SectionTitle>
                <BarChart data={weeklyLeaks} color="#e0284a" />
                <div style={{ marginTop:8, fontFamily:'var(--font-mono)', fontSize:10, color:'var(--text-3)' }}>
                  {weeklyLeaks.reduce((s,d) => s+d.value, 0)} total this week
                </div>
              </Card>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(150px, 1fr))', gap:12, marginBottom:14 }}>
              {[
                { label:'Avg Daily Use',    val:'~2.1%',                              col:'#2563eb' },
                { label:'Est. Lifespan',    val:`~${estDays}d`,                       col:'#00b87a' },
                { label:'Leak Rate',        val:`${(totalLeaks/7).toFixed(1)}/day`,   col:'#e07b00' },
                { label:'Total Leaks',      val:totalLeaks,                           col:'#e0284a' },
              ].map((s,i) => (
                <Card key={i} highlight accent={s.col} style={{ textAlign:'center', padding:'16px' }}>
                  <div style={{ fontFamily:'var(--font-disp)', fontSize:28, fontWeight:800, color:s.col, lineHeight:1 }}>{s.val}</div>
                  <div style={{ fontFamily:'var(--font-mono)', fontSize:9, color:'var(--text-3)', marginTop:7, letterSpacing:'0.06em', textTransform:'uppercase' }}>{s.label}</div>
                </Card>
              ))}
            </div>
            <Card>
              <SectionTitle>Gas Level Trend (Last {Math.min(levelHistory.length,60)} Readings)</SectionTitle>
              <div style={{ height:72 }}><Sparkline data={levelHistory} color="#2563eb" height={72} /></div>
              <div style={{ display:'flex', justifyContent:'space-between', marginTop:5, fontFamily:'var(--font-mono)', fontSize:9, color:'var(--text-3)' }}>
                <span>oldest</span><span>now: {Math.round(gasLevel)}%</span>
              </div>
            </Card>
          </>
        )}

        {/* ════ DEVICE ════ */}
        {tab === 'device' && (
          <>
            {/* Cooking Mode Toggle — prominent at top */}
            <Card highlight={sensorMuted} accent="#e07b00" style={{ marginBottom:14 }}>
              <SectionTitle>Sensor Controls</SectionTitle>
              <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
                <Toggle
                  on={sensorMuted}
                  onChange={v => { setSensorMuted(v); if (!v) dismissAlarm() }}
                  label="🍳 Cooking Mode"
                  sublabel="Mutes the MQ6 leakage sensor to prevent false alarms while cooking. Re-enable after cooking."
                  color="#e07b00"
                />
                {sensorMuted && (
                  <div style={{ padding:'10px 14px', borderRadius:9, background:'#fff3cd', border:'1px solid #f0c040' }}>
                    <span style={{ fontFamily:'var(--font-body)', fontSize:12, color:'#b07800', fontWeight:600 }}>
                      ⚠️ Leakage alerts are currently suppressed. Remember to turn this off after cooking.
                    </span>
                  </div>
                )}
              </div>
            </Card>

            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(260px, 1fr))', gap:14, marginBottom:14 }}>
              <Card accent="#2563eb">
                <SectionTitle>ESP32 Status</SectionTitle>
                {[
                  { k:'Connection',  v: connected ? 'Online' : demoMode ? 'Demo Mode' : 'Offline', col: connected ? '#00b87a' : demoMode ? '#e07b00' : '#e0284a' },
                  { k:'Last Data',   v: lastSeen.toLocaleTimeString(), col:null },
                  { k:'Protocol',    v:'HTTP POST → Supabase', col:null },
                  { k:'Send Rate',   v:'Every 5 seconds', col:null },
                  { k:'Firmware',    v:'GasWatch v1.0.0', col:'#2563eb' },
                  { k:'Data Tables', v:'gas_levels · gas_leakages', col:null },
                ].map((r,i,arr) => (
                  <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 0', borderBottom: i<arr.length-1 ? '1px solid var(--border)' : 'none', gap:8 }}>
                    <span style={{ fontFamily:'var(--font-body)', fontSize:13, color:'var(--text-3)', flexShrink:0 }}>{r.k}</span>
                    <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:r.col||'var(--text-1)', textAlign:'right' }}>{r.v}</span>
                  </div>
                ))}
              </Card>

              <Card>
                <SectionTitle>Sensor Health</SectionTitle>
                {[
                  { name:'MQ6 Gas Sensor',     type:'Leakage Detection',  health: sensorMuted ? 0 : connected ? 98  : 0, col:'#00b87a', muted: sensorMuted },
                  { name:'DYP-L06 Ultrasonic', type:'Gas Level (UART)',    health: connected ? 100 : 0, col:'#2563eb', muted: false },
                ].map((s,i) => (
                  <div key={i} style={{ padding:'13px', background:'var(--surface2)', borderRadius:'var(--r-sm)', border:'1px solid var(--border)', marginBottom:10 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:9 }}>
                      <div>
                        <div style={{ fontFamily:'var(--font-body)', fontSize:13, fontWeight:600, color:'var(--text-1)' }}>{s.name}</div>
                        <div style={{ fontFamily:'var(--font-mono)', fontSize:10, color:'var(--text-3)', marginTop:2 }}>{s.type}</div>
                      </div>
                      <Chip label={s.muted ? 'MUTED' : connected ? 'ACTIVE' : 'OFFLINE'} color={s.muted ? '#e07b00' : connected ? '#00b87a' : '#e0284a'} />
                    </div>
                    <div style={{ background:'var(--surface3)', borderRadius:4, height:5, overflow:'hidden' }}>
                      <div style={{ width:`${s.health}%`, height:'100%', background:s.muted?'#e07b00':s.col, borderRadius:4, transition:'width 1s ease' }} />
                    </div>
                    <div style={{ fontFamily:'var(--font-mono)', fontSize:9, color:'var(--text-3)', textAlign:'right', marginTop:3 }}>{s.muted ? 'Muted' : `${s.health}% health`}</div>
                  </div>
                ))}
              </Card>
            </div>

            <Card>
              <SectionTitle>Setup Checklist</SectionTitle>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:10 }}>
                {[
                  { icon:'🔗', title:'ESP32 WiFi', desc:'Set WIFI_SSID + WIFI_PASSWORD in firmware. ESP32 must be on same network.' },
                  { icon:'🗄️', title:'Supabase', desc:'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env before deploying.' },
                  { icon:'📊', title:'Tables', desc:'ESP32 POSTs to gas_levels and gas_leakages. Run supabase_schema.sql first.' },
                  { icon:'📡', title:'Realtime', desc:'Enable Realtime on both tables in Supabase → Database → Replication.' },
                ].map((c,i) => (
                  <div key={i} style={{ padding:'13px', background:'var(--surface2)', borderRadius:'var(--r-sm)', border:'1px solid var(--border)', display:'flex', gap:11 }}>
                    <span style={{ fontSize:18, flexShrink:0 }}>{c.icon}</span>
                    <div>
                      <div style={{ fontFamily:'var(--font-body)', fontSize:13, fontWeight:600, marginBottom:3 }}>{c.title}</div>
                      <div style={{ fontFamily:'var(--font-body)', fontSize:12, color:'var(--text-3)', lineHeight:1.5 }}>{c.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}
      </main>

      {/* ── MOBILE BOTTOM NAV ──────────────────────────────────── */}
      <div id="mob-nav" style={{
        display:'none', position:'fixed', bottom:0, left:0, right:0,
        background:'rgba(255,255,255,0.96)', backdropFilter:'blur(16px)',
        borderTop:'1px solid var(--border)',
        padding:`8px 0 max(8px, env(safe-area-inset-bottom))`, zIndex:200,
      }}>
        {navItems.map(n => (
          <button key={n.id} onClick={() => setTab(n.id)} style={{
            flex:1, display:'flex', flexDirection:'column', alignItems:'center',
            gap:3, padding:'5px 4px', position:'relative',
            color: tab===n.id ? '#2563eb' : 'var(--text-3)',
          }}>
            <span style={{ fontSize:17 }}>{n.icon}</span>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:9, fontWeight:600, letterSpacing:'0.05em' }}>{n.label}</span>
            {n.badge > 0 && (
              <span style={{ position:'absolute', top:1, right:'12%', background:'#e0284a', color:'#fff', fontSize:8, fontWeight:700, borderRadius:8, padding:'0 4px', fontFamily:'var(--font-mono)' }}>{n.badge}</span>
            )}
          </button>
        ))}
      </div>

      <style>{`
        @media (max-width: 640px) {
          #mob-nav { display: flex !important; }
          main { padding: 12px 10px 80px !important; }
          header { padding: 0 10px !important; }
          nav button { padding: 12px 12px !important; font-size: 12px !important; }
        }
        nav::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  )
}
