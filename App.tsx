import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient, Session } from "@supabase/supabase-js";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown,
  CircleDollarSign, Clock3, Download, FileText, LayoutDashboard, LogOut, Menu,
  Moon, MoreHorizontal, Plus, QrCode, Search, Settings2, ShieldCheck, Users,
  Wallet, X, BriefcaseBusiness, ClipboardList, RefreshCw, AlertCircle
} from "lucide-react";
import "./styles.css";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

type Profile = { id: string; display_name: string; role: string; phone?: string | null };
type Employee = {
  id: string; employee_code: string; first_name: string; last_name: string;
  position: string; department_id: string | null; hire_date: string; contract_type: string;
  email: string | null; phone: string | null; base_salary: number; status: string;
};
type AttendanceRow = {
  employee_id: string; work_date: string; daily_status: string | null;
  clock_in: string | null; clock_out: string | null;
};
type LeaveRow = { id: string; employee_id: string; start_date: string; end_date: string; reason: string; status: string };
type Department = { id: string; name: string };
type PayrollPeriod = { id: string; label: string; start_date: string; end_date: string; status: string };
type View = "dashboard" | "employees" | "attendance" | "schedules" | "leave" | "payroll" | "settings";

const nav: { id: View; label: string; icon: React.ElementType }[] = [
  { id: "dashboard", label: "Vue d’ensemble", icon: LayoutDashboard },
  { id: "employees", label: "Employés", icon: Users },
  { id: "attendance", label: "Pointages", icon: Clock3 },
  { id: "schedules", label: "Plannings", icon: CalendarDays },
  { id: "leave", label: "Congés & absences", icon: ClipboardList },
  { id: "payroll", label: "Paie", icon: Wallet },
];

const money = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n || 0) + " FCFA";
const dateLabel = (d: string) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Porto-Novo" }).format(new Date(d));
const timeLabel = (d: string | null) => d ? new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Porto-Novo" }).format(new Date(d)) : "—";
const initials = (a: string, b: string) => (a?.[0] || "") + (b?.[0] || "");

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [view, setView] = useState<View>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [search, setSearch] = useState("");
  const [showEmployeeForm, setShowEmployeeForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!supabase || !session?.user) { setProfile(null); return; }
    const { data, error: e } = await supabase.from("profiles").select("id,display_name,role,phone").eq("id", session.user.id).maybeSingle();
    if (e) setError(e.message);
    setProfile(data as Profile | null);
  }, [session]);

  const loadData = useCallback(async () => {
    if (!supabase || !session || !profile) return;
    setLoading(true); setError("");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Porto-Novo" }).format(new Date());
    const [emp, att, leave, dept, payroll] = await Promise.all([
      supabase.from("employees").select("id,employee_code,first_name,last_name,position,department_id,hire_date,contract_type,email,phone,base_salary,status").order("created_at", { ascending: false }),
      supabase.from("daily_attendance_status").select("employee_id,work_date,daily_status,clock_in,clock_out").eq("work_date", today),
      supabase.from("leave_requests").select("id,employee_id,start_date,end_date,reason,status").order("created_at", { ascending: false }).limit(50),
      supabase.from("departments").select("id,name").eq("is_active", true).order("name"),
      supabase.from("payroll_periods").select("id,label,start_date,end_date,status").order("start_date", { ascending: false }).limit(12),
    ]);
    const firstError = [emp, att, leave, dept, payroll].find(x => x.error)?.error;
    if (firstError) setError(firstError.message);
    setEmployees((emp.data || []) as Employee[]);
    setAttendance((att.data || []) as AttendanceRow[]);
    setLeaves((leave.data || []) as LeaveRow[]);
    setDepartments((dept.data || []) as Department[]);
    setPeriods((payroll.data || []) as PayrollPeriod[]);
    setLoading(false);
  }, [session, profile]);

  useEffect(() => { loadProfile(); }, [loadProfile]);
  useEffect(() => { loadData(); }, [loadData]);

  const employeeById = useMemo(() => new Map(employees.map(e => [e.id, e])), [employees]);
  const activeEmployees = employees.filter(e => e.status === "active").length;
  const presentToday = attendance.filter(a => ["present", "late", "corrected"].includes(a.daily_status || "") && a.clock_in).length;
  const lateToday = attendance.filter(a => a.daily_status === "late").length;
  const pendingLeaves = leaves.filter(l => l.status === "pending").length;
  const filteredEmployees = employees.filter(e => [e.first_name, e.last_name, e.employee_code, e.position].join(" ").toLowerCase().includes(search.toLowerCase()));

  const signOut = async () => { if (supabase) await supabase.auth.signOut(); setProfile(null); };
  const updateLeave = async (id: string, status: "approved" | "rejected") => {
    if (!supabase) return;
    const { error: e } = await supabase.from("leave_requests").update({ status, reviewed_by: session?.user.id, reviewed_at: new Date().toISOString() }).eq("id", id);
    if (e) setError(e.message); else loadData();
  };

  const addEmployee = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase) return;
    const form = new FormData(event.currentTarget);
    setSaving(true); setError("");
    const payload = {
      employee_code: String(form.get("employee_code") || "").trim(),
      first_name: String(form.get("first_name") || "").trim(),
      last_name: String(form.get("last_name") || "").trim(),
      position: String(form.get("position") || "").trim(),
      department_id: String(form.get("department_id") || "") || null,
      hire_date: String(form.get("hire_date") || ""),
      contract_type: String(form.get("contract_type") || "CDI"),
      email: String(form.get("email") || "").trim() || null,
      phone: String(form.get("phone") || "").trim() || null,
      base_salary: Number(form.get("base_salary") || 0),
      status: "active",
    };
    const { error: e } = await supabase.from("employees").insert(payload);
    if (e) setError(e.message);
    else { setShowEmployeeForm(false); await loadData(); }
    setSaving(false);
  };

  if (!authReady) return <div className="boot"><div className="brand-mark">P</div><span>Initialisation de PayFlow…</span></div>;
  if (!supabase) return <ConfigScreen />;
  if (!session) return <Login onLogin={setSession} />;
  if (!profile) return <div className="boot"><div className="spinner" /><span>Vérification des accès…</span></div>;
  if (!["super_admin", "admin", "manager", "accountant"].includes(profile.role)) {
    return <div className="access-denied"><div className="brand-mark">P</div><h1>Espace employé</h1><p>Votre compte est authentifié, mais l’espace de gestion n’est pas accessible avec ce profil.</p><p>Contactez un administrateur pour toute modification de vos droits.</p><button className="btn btn-outline" onClick={signOut}><LogOut size={16}/> Se déconnecter</button></div>;
  }

  return (
    <div className={dark ? "app-shell dark" : "app-shell"}>
      <aside className={"sidebar " + (mobileOpen ? "open" : "")}>
        <div className="brand"><div className="brand-mark">P</div><div><strong>PayFlow</strong><span>GESTION DU PERSONNEL</span></div><button className="icon-btn mobile-close" onClick={() => setMobileOpen(false)}><X size={18}/></button></div>
        <div className="workspace"><span className="workspace-dot"/><div><b>Espace administration</b><small>Organisation active</small></div><ChevronDown size={15}/></div>
        <div className="nav-caption">MENU PRINCIPAL</div>
        <nav>{nav.map(item => <button key={item.id} className={"nav-link " + (view === item.id ? "active" : "")} onClick={() => { setView(item.id); setMobileOpen(false); }}><item.icon size={18}/><span>{item.label}</span>{item.id === "leave" && pendingLeaves > 0 && <i className="nav-count">{pendingLeaves}</i>}</button>)}</nav>
        <div className="sidebar-bottom">
          <button className={"nav-link " + (view === "settings" ? "active" : "")} onClick={() => setView("settings")}><Settings2 size={18}/><span>Paramètres</span></button>
          <div className="sidebar-help"><ShieldCheck size={18}/><div><b>Vos données sont protégées</b><small>Accès sécurisé par rôle</small></div></div>
          <div className="user-mini"><div className="avatar avatar-gold">{initials(profile.display_name, "")}</div><div className="user-meta"><b>{profile.display_name}</b><small>{profile.role === "super_admin" ? "Super administrateur" : profile.role === "admin" ? "Administrateur" : profile.role === "manager" ? "Gestionnaire" : "Comptable"}</small></div><button className="icon-btn" title="Déconnexion" onClick={signOut}><LogOut size={17}/></button></div>
        </div>
      </aside>
      {mobileOpen && <button className="scrim" onClick={() => setMobileOpen(false)} aria-label="Fermer le menu"/>}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-btn menu-toggle" onClick={() => setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumb">PayFlow <span>/</span> <b>{nav.find(n => n.id === view)?.label || "Paramètres"}</b></div></div>
          <div className="topbar-actions"><div className="today-chip"><CalendarDays size={15}/>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Africa/Porto-Novo" }).format(new Date())}</div><button className="icon-btn" onClick={() => setDark(!dark)} title="Changer le thème"><Moon size={18}/></button><button className="icon-btn notification-btn" title="Notifications"><Bell size={18}/>{pendingLeaves > 0 && <i/>}</button><div className="top-avatar">{initials(profile.display_name, "")}</div></div>
        </header>
        <section className="content">
          {error && <div className="alert"><AlertCircle size={17}/><span>{error}</span><button onClick={() => setError("")}><X size={15}/></button></div>}
          {view === "dashboard" && <Dashboard employees={employees} active={activeEmployees} present={presentToday} late={lateToday} pending={pendingLeaves} attendance={attendance} employeeById={employeeById} onNavigate={setView} loading={loading} />}
          {view === "employees" && <Employees employees={filteredEmployees} departments={departments} search={search} setSearch={setSearch} onAdd={() => setShowEmployeeForm(true)} loading={loading} />}
          {view === "attendance" && <Attendance attendance={attendance} employeeById={employeeById} loading={loading} onRefresh={loadData} />}
          {view === "schedules" && <Schedules employees={employees} />}
          {view === "leave" && <Leaves leaves={leaves} employeeById={employeeById} onUpdate={updateLeave} />}
          {view === "payroll" && <Payroll periods={periods} employees={employees} />}
          {view === "settings" && <Settings profile={profile} />}
        </section>
        <footer className="footer"><span>PayFlow <b>•</b> Gestion du personnel</span><span>FCFA (XOF) <b>•</b> Africa/Porto-Novo</span></footer>
      </main>
      {showEmployeeForm && <EmployeeModal departments={departments} onClose={() => setShowEmployeeForm(false)} onSubmit={addEmployee} saving={saving}/>}
    </div>
  );
}

function ConfigScreen() {
  return <div className="access-denied"><div className="brand-mark">P</div><h1>PayFlow n’est pas encore configuré</h1><p>Les variables d’environnement Supabase sont absentes. Ajoutez VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY dans l’environnement de déploiement.</p></div>;
}

function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const submit = async (e: FormEvent) => { e.preventDefault(); if (!supabase) return; setBusy(true); setError(""); const { data, error: err } = await supabase.auth.signInWithPassword({ email, password }); if (err) setError(err.message); else if (data.session) onLogin(data.session); setBusy(false); };
  return <div className="login-page"><div className="login-art"><div className="art-orb orb-one"/><div className="art-orb orb-two"/><div className="login-brand"><div className="brand-mark">P</div><span>PayFlow</span></div><div className="art-copy"><span className="eyebrow">PILOTAGE DES RESSOURCES HUMAINES</span><h1>La gestion du personnel,<br/><em>en toute maîtrise.</em></h1><p>Une vision claire de vos équipes, des présences et de la paie. Tout votre personnel, un seul espace.</p><div className="art-foot"><ShieldCheck size={17}/> Une plateforme sécurisée et centralisée</div></div><div className="art-grid"/></div><div className="login-panel"><div className="login-form-wrap"><div className="mobile-brand"><div className="brand-mark">P</div><b>PayFlow</b></div><span className="eyebrow">BON RETOUR</span><h2>Connexion</h2><p className="muted">Accédez à votre espace de gestion.</p><form onSubmit={submit}><label>Adresse e-mail</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nom@entreprise.com" required/><label>Mot de passe</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Votre mot de passe" required/><button className="btn btn-primary login-submit" disabled={busy}>{busy ? "Connexion…" : "Se connecter"} <ArrowUpRight size={17}/></button>{error && <div className="form-error">{error}</div>}</form><div className="login-note"><ShieldCheck size={15}/> Connexion protégée par Supabase Auth</div></div><div className="login-copyright">© {new Date().getFullYear()} PayFlow. Tous droits réservés.</div></div></div>;
}

function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-title"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function Dashboard({ employees, active, present, late, pending, attendance, employeeById, onNavigate, loading }: any) {
  const cards = [
    { label: "Effectif actif", value: active, hint: employees.length + " dossiers enregistrés", icon: Users, trend: "Équipe" },
    { label: "Présents aujourd’hui", value: present, hint: "Pointages enregistrés", icon: Activity, trend: "Présence" },
    { label: "Retards du jour", value: late, hint: "À suivre aujourd’hui", icon: Clock3, trend: "Ponctualité" },
    { label: "Congés à valider", value: pending, hint: "Demandes en attente", icon: CalendarDays, trend: "À traiter" },
  ];
  return <><PageTitle eyebrow="TABLEAU DE BORD" title="Bonjour, bienvenue." description="Voici la situation de votre organisation aujourd’hui." action={<button className="btn btn-outline" onClick={()=>onNavigate("attendance")}><Download size={16}/> Voir les pointages</button>}/><div className="stat-grid">{cards.map((c:any,i:number)=><div className="stat-card" key={c.label}><div className="stat-top"><span>{c.label}</span><div className={"stat-icon stat-icon-"+i}><c.icon size={19}/></div></div><div className="stat-value">{loading ? "—" : c.value}</div><div className="stat-foot"><span>{c.hint}</span><span className="stat-tag">{c.trend}</span></div></div>)}</div><div className="dashboard-grid"><div className="panel attendance-panel"><div className="panel-head"><div><h3>Pointages du jour</h3><p>Suivi des présences enregistrées</p></div><button className="text-link" onClick={()=>onNavigate("attendance")}>Tout voir <ArrowUpRight size={15}/></button></div>{attendance.length ? <div className="table-wrap"><table><thead><tr><th>Employé</th><th>Arrivée</th><th>Départ</th><th>Statut</th></tr></thead><tbody>{attendance.slice(0,6).map((a:AttendanceRow)=><tr key={a.employee_id}><td><div className="person-cell"><div className="avatar">{initials(employeeById.get(a.employee_id)?.first_name || "?", employeeById.get(a.employee_id)?.last_name || "")}</div><div><b>{employeeById.get(a.employee_id)?.first_name || "Employé"} {employeeById.get(a.employee_id)?.last_name || ""}</b><small>{employeeById.get(a.employee_id)?.position || "—"}</small></div></div></td><td>{timeLabel(a.clock_in)}</td><td>{timeLabel(a.clock_out)}</td><td><Status value={a.daily_status || "pending"}/></td></tr>)}</tbody></table></div> : <Empty icon={Clock3} title="Aucun pointage pour aujourd’hui" text="Les pointages apparaîtront ici dès leur enregistrement."/>}</div><div className="panel quick-panel"><div className="panel-head"><div><h3>Accès rapide</h3><p>Les actions les plus utilisées</p></div></div><button className="quick-action" onClick={()=>onNavigate("employees")}><span className="quick-icon"><Users size={18}/></span><span><b>Gérer les employés</b><small>Consulter et ajouter des dossiers</small></span><ArrowUpRight size={16}/></button><button className="quick-action" onClick={()=>onNavigate("schedules")}><span className="quick-icon"><CalendarDays size={18}/></span><span><b>Organiser les plannings</b><small>Consulter les horaires de travail</small></span><ArrowUpRight size={16}/></button><button className="quick-action" onClick={()=>onNavigate("payroll")}><span className="quick-icon"><CircleDollarSign size={18}/></span><span><b>Suivre la paie</b><small>Voir les périodes et les états</small></span><ArrowUpRight size={16}/></button><div className="qr-callout"><div className="qr-callout-icon"><QrCode size={20}/></div><div><b>Pointage par QR Code</b><p>Le module sera activé après la mise en place de la validation sécurisée côté serveur.</p></div></div></div></div></>;
}

function Employees({ employees, departments, search, setSearch, onAdd, loading }: any) {
  const dep = new Map(departments.map((d:Department)=>[d.id,d.name]));
  return <><PageTitle eyebrow="RESSOURCES HUMAINES" title="Employés" description="Centralisez les dossiers et les informations de votre personnel." action={<button className="btn btn-primary" onClick={onAdd}><Plus size={17}/> Ajouter un employé</button>}/><div className="panel"><div className="list-toolbar"><div><b>Liste du personnel</b><small>{employees.length} résultat(s)</small></div><div className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un employé…"/></div></div><div className="table-wrap"><table><thead><tr><th>Employé</th><th>Matricule</th><th>Poste</th><th>Département</th><th>Contrat</th><th>Salaire de base</th><th>Statut</th></tr></thead><tbody>{employees.map((e:Employee)=><tr key={e.id}><td><div className="person-cell"><div className="avatar">{initials(e.first_name,e.last_name)}</div><div><b>{e.first_name} {e.last_name}</b><small>{e.email || e.phone || "Coordonnées non renseignées"}</small></div></div></td><td><span className="code-pill">{e.employee_code}</span></td><td>{e.position}</td><td>{dep.get(e.department_id) || "—"}</td><td>{e.contract_type}</td><td className="amount">{money(Number(e.base_salary))}</td><td><Status value={e.status}/></td></tr>)}</tbody></table>{!employees.length && <Empty icon={Users} title={loading ? "Chargement…" : "Aucun employé enregistré"} text="Ajoutez votre premier dossier pour commencer à utiliser PayFlow."/>}</div></div></>;
}

function Attendance({ attendance, employeeById, loading, onRefresh }: any) {
  return <><PageTitle eyebrow="SUIVI DU TEMPS" title="Pointages" description="Consultez les arrivées, départs et anomalies de présence." action={<button className="btn btn-outline" onClick={onRefresh}><RefreshCw size={16}/> Actualiser</button>}/><div className="stat-grid compact"><div className="stat-card"><span>Enregistrements du jour</span><strong>{attendance.length}</strong></div><div className="stat-card"><span>Présences</span><strong>{attendance.filter((a:AttendanceRow)=>a.clock_in).length}</strong></div><div className="stat-card"><span>Retards</span><strong>{attendance.filter((a:AttendanceRow)=>a.daily_status==="late").length}</strong></div></div><div className="panel"><div className="panel-head"><div><h3>Journal des présences</h3><p>Journée en cours — fuseau Africa/Porto-Novo</p></div></div><div className="table-wrap"><table><thead><tr><th>Employé</th><th>Date</th><th>Heure d’arrivée</th><th>Heure de départ</th><th>État</th></tr></thead><tbody>{attendance.map((a:AttendanceRow)=><tr key={a.employee_id}><td>{employeeById.get(a.employee_id)?.first_name || "—"} {employeeById.get(a.employee_id)?.last_name || ""}</td><td>{dateLabel(a.work_date)}</td><td>{timeLabel(a.clock_in)}</td><td>{timeLabel(a.clock_out)}</td><td><Status value={a.daily_status || "pending"}/></td></tr>)}</tbody></table>{!attendance.length && <Empty icon={Clock3} title={loading ? "Chargement…" : "Aucune donnée de présence"} text="Les données apparaîtront lorsqu’un planning et des pointages seront disponibles."/>}</div></div></>;
}

function Schedules({ employees }: { employees: Employee[] }) {
  return <><PageTitle eyebrow="ORGANISATION" title="Plannings" description="Préparez les horaires de travail et suivez la couverture de vos équipes."/><div className="notice-card"><CalendarDays size={22}/><div><b>Gestion des plannings</b><p>La base de données est prête à recevoir les horaires sur 7 jours. L’éditeur hebdomadaire sera activé avec les droits de gestion et les règles de validation correspondantes.</p><small>{employees.length} employé(s) disponibles pour la planification.</small></div></div><div className="panel muted-panel"><div className="panel-head"><div><h3>Règles de planification</h3><p>Paramètres de référence de l’organisation</p></div></div><div className="rule-row"><span>Fuseau horaire</span><b>Africa/Porto-Novo (UTC+1)</b></div><div className="rule-row"><span>Détection des retards</span><b>Selon l’heure de début planifiée</b></div><div className="rule-row"><span>Cycle de planification</span><b>7 jours</b></div></div></>;
}

function Leaves({ leaves, employeeById, onUpdate }: any) {
  return <><PageTitle eyebrow="ABSENCES" title="Congés & absences" description="Examinez les demandes et prenez vos décisions de validation."/><div className="panel"><div className="panel-head"><div><h3>Demandes de congé</h3><p>{leaves.filter((l:LeaveRow)=>l.status==="pending").length} demande(s) en attente</p></div></div><div className="table-wrap"><table><thead><tr><th>Employé</th><th>Période</th><th>Motif</th><th>Statut</th><th>Décision</th></tr></thead><tbody>{leaves.map((l:LeaveRow)=><tr key={l.id}><td><b>{employeeById.get(l.employee_id)?.first_name || "—"} {employeeById.get(l.employee_id)?.last_name || ""}</b></td><td>{dateLabel(l.start_date)} – {dateLabel(l.end_date)}</td><td>{l.reason}</td><td><Status value={l.status}/></td><td>{l.status==="pending" ? <div className="row-actions"><button className="approve-btn" onClick={()=>onUpdate(l.id,"approved")} title="Approuver"><Check size={16}/></button><button className="reject-btn" onClick={()=>onUpdate(l.id,"rejected")} title="Refuser"><X size={16}/></button></div> : "—"}</td></tr>)}</tbody></table>{!leaves.length && <Empty icon={ClipboardList} title="Aucune demande pour le moment" text="Les demandes soumises par les employés apparaîtront ici."/>}</div></div></>;
}

function Payroll({ periods, employees }: { periods: PayrollPeriod[]; employees: Employee[] }) {
  return <><PageTitle eyebrow="RÉMUNÉRATION" title="Paie" description="Suivez les périodes de paie et préparez les états de rémunération."/><div className="stat-grid compact"><div className="stat-card"><span>Employés actifs</span><strong>{employees.filter(e=>e.status==="active").length}</strong></div><div className="stat-card"><span>Périodes enregistrées</span><strong>{periods.length}</strong></div><div className="stat-card"><span>Devise</span><strong>FCFA</strong></div></div><div className="panel"><div className="panel-head"><div><h3>Périodes de paie</h3><p>Historique et suivi des traitements</p></div></div><div className="table-wrap"><table><thead><tr><th>Période</th><th>Début</th><th>Fin</th><th>Statut</th></tr></thead><tbody>{periods.map(p=><tr key={p.id}><td><b>{p.label}</b></td><td>{dateLabel(p.start_date)}</td><td>{dateLabel(p.end_date)}</td><td><Status value={p.status}/></td></tr>)}</tbody></table>{!periods.length && <Empty icon={Wallet} title="Aucune période de paie" text="Créez une période pour commencer la préparation des bulletins."/>}</div></div><div className="notice-card"><AlertCircle size={21}/><div><b>Calculs de paie configurables</b><p>Les montants sont affichés en FCFA. Les règles de cotisations, impôts et retenues doivent être définies et validées avant l’automatisation des calculs.</p></div></div></>;
}

function Settings({ profile }: { profile: Profile }) {
  return <><PageTitle eyebrow="CONFIGURATION" title="Paramètres" description="Informations générales et préférences de votre espace PayFlow."/><div className="settings-grid"><div className="panel"><div className="panel-head"><div><h3>Profil connecté</h3><p>Informations du compte courant</p></div><ShieldCheck size={20}/></div><div className="setting-row"><span>Nom affiché</span><b>{profile.display_name}</b></div><div className="setting-row"><span>Rôle</span><b>{profile.role}</b></div><div className="setting-row"><span>Identifiant</span><b className="mono">{profile.id.slice(0,8)}…</b></div></div><div className="panel"><div className="panel-head"><div><h3>Paramètres régionaux</h3><p>Référentiel de l’application</p></div></div><div className="setting-row"><span>Devise</span><b>Franc CFA (XOF)</b></div><div className="setting-row"><span>Fuseau horaire</span><b>Africa/Porto-Novo</b></div><div className="setting-row"><span>Départ autorisé</span><b>À partir de 12 h 05</b></div><div className="setting-row"><span>Thème</span><b>Clair / sombre</b></div></div></div></>;
}

function EmployeeModal({ departments, onClose, onSubmit, saving }: any) {
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">NOUVEAU DOSSIER</span><h2>Ajouter un employé</h2><p>Renseignez les informations essentielles du collaborateur.</p></div><button className="icon-btn" onClick={onClose}><X size={19}/></button></div><form onSubmit={onSubmit}><div className="form-grid"><div><label>Prénom *</label><input name="first_name" required/></div><div><label>Nom *</label><input name="last_name" required/></div><div><label>Matricule *</label><input name="employee_code" placeholder="Ex. PF-001" required/></div><div><label>Poste occupé *</label><input name="position" required/></div><div><label>Département</label><select name="department_id"><option value="">Non défini</option>{departments.map((d:Department)=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div><div><label>Type de contrat</label><select name="contract_type"><option>CDI</option><option>CDD</option><option>Stage</option><option>Journalier</option></select></div><div><label>Date d’embauche *</label><input name="hire_date" type="date" required defaultValue={new Date().toISOString().slice(0,10)}/></div><div><label>Salaire de base (FCFA) *</label><input name="base_salary" type="number" min="0" step="1" required defaultValue="0"/></div><div><label>E-mail</label><input name="email" type="email"/></div><div><label>Téléphone</label><input name="phone" type="tel"/></div></div><div className="modal-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Annuler</button><button className="btn btn-primary" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer l’employé"}</button></div></form></div></div>;
}

function Status({ value }: { value: string }) {
  const labels: Record<string,string> = { active:"Actif", inactive:"Inactif", suspended:"Suspendu", present:"Présent", late:"En retard", unscheduled:"Hors planning", corrected:"Corrigé", pending:"En attente", approved:"Approuvé", rejected:"Refusé", cancelled:"Annulé", draft:"Brouillon", review:"À vérifier", paid:"Payé" };
  return <span className={"status status-"+value}>{labels[value] || value}</span>;
}
function Empty({ icon: Icon, title, text }: any) { return <div className="empty-state"><div><Icon size={22}/></div><b>{title}</b><p>{text}</p></div>; }
