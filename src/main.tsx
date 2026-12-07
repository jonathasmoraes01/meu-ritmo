import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Apple, BarChart3, Bell, BookOpen, CalendarDays, ChevronDown, CircleHelp, Droplets, House, Leaf, ListTodo, Menu as MenuIcon, Moon, PackageOpen, Pill, Settings as SettingsIcon, ShoppingBasket, Sparkles, Sun, UserRound, X, Zap } from 'lucide-react';
import { initializeStore, useStorageError, useStored } from './store';
import type { Profile } from './model';
import Dashboard from './Dashboard';
import Hydration from './Hydration';
import Menu from './Menu';
import Shopping from './Shopping';
import Routine, { ReminderMonitor } from './Routine';
import Settings from './Settings';
import { applyServiceWorkerUpdate, registerServiceWorker } from './pwa';
import './style.css';

const Health = lazy(() => import('./Health'));

const sections = [
  { label: 'PAINEL', links: [
    { id: 'hoje', label: 'Hoje', icon: House },
    { id: 'rotina', label: 'Rotina', icon: CalendarDays },
    { id: 'hidratacao', label: 'Hidratação', icon: Droplets },
    { id: 'diario', label: 'Diário', icon: BookOpen }
  ] },
  { label: 'ALIMENTAÇÃO', links: [
    { id: 'cardapio', label: 'Cardápio', icon: ListTodo },
    { id: 'rapido', label: 'Estou sem tempo', icon: Zap },
    { id: 'petiscos', label: 'Petiscos', icon: Apple },
    { id: 'compras', label: 'Compras', icon: ShoppingBasket },
    { id: 'despensa', label: 'Despensa', icon: PackageOpen },
    { id: 'claude', label: 'Comprar com Claude', icon: Sparkles }
  ] },
  { label: 'ACOMPANHAMENTO', links: [
    { id: 'saude', label: 'Saúde', icon: CircleHelp },
    { id: 'medicamento', label: 'Medicamento', icon: Pill },
    { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
    { id: 'configuracoes', label: 'Configurações', icon: SettingsIcon }
  ] }
];
const mobile = [
  {id:'hoje', label:'Hoje', icon:House},
  {id:'cardapio', label:'Cardápio', icon:ListTodo},
  {id:'compras', label:'Compras', icon:ShoppingBasket},
  {id:'saude', label:'Saúde', icon:CircleHelp}
];
const validRoutes = sections.flatMap(section => section.links.map(link => link.id));
function routeFromHash() {
  const route = location.hash.slice(1);
  return validRoutes.includes(route) ? route : 'hoje';
}
function Screen({route}: {route:string}) {
  switch (route) {
    case 'cardapio': return <Menu key={route} mode="menu"/>;
    case 'rapido': return <Menu key={route} mode="quick"/>;
    case 'petiscos': return <Menu key={route} mode="snacks"/>;
    case 'compras': return <Shopping key={route} mode="shopping"/>;
    case 'despensa': return <Shopping key={route} mode="pantry"/>;
    case 'claude': return <Shopping key={route} mode="claude"/>;
    case 'diario': return <Health key={route} mode="diary"/>;
    case 'saude': return <Health key={route} mode="health"/>;
    case 'medicamento': return <Health key={route} mode="medication"/>;
    case 'relatorios': return <Health key={route} mode="reports"/>;
    case 'rotina': return <Routine/>;
    case 'configuracoes': return <Settings/>;
    case 'hidratacao': return <Hydration/>;
    default: return <Dashboard/>;
  }
}

function App() {
  const [route, setRoute] = useState(routeFromHash);
  const [showMenu, setShowMenu] = useState(false);
  const [update, setUpdate] = useState(false);
  const [profile] = useStored<Profile>('profile', {});
  const [theme, setTheme] = useStored<'light'|'dark'|'system'>('theme','system');
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  const storageError = useStorageError();

  useEffect(() => {
    function navigate() {
      setRoute(routeFromHash());
      setShowMenu(false);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('main')?.focus({ preventScroll:true }));
    }
    function available() { setUpdate(true); }
    const query = matchMedia('(prefers-color-scheme: dark)');
    function change(event: MediaQueryListEvent) { setSystemDark(event.matches); }
    window.addEventListener('hashchange', navigate);
    window.addEventListener('meu-ritmo:update-ready', available);
    query.addEventListener('change', change);
    registerServiceWorker();
    return () => {
      window.removeEventListener('hashchange', navigate);
      window.removeEventListener('meu-ritmo:update-ready', available);
      query.removeEventListener('change', change);
    };
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);

  return <div className="shell">
    <button className="skip-link" onClick={() => document.querySelector<HTMLElement>('main')?.focus()}>Pular para o conteúdo</button>
    <aside className={`sidebar ${showMenu ? 'sidebar-open' : ''}`} onKeyDown={event => { if (event.key === 'Escape') setShowMenu(false); }}>
      <a className="brand" href="#hoje" onClick={() => setShowMenu(false)}><span><Leaf size={23}/></span>Meu Ritmo</a>
      <button className="icon-button close-sidebar" aria-label="Fechar menu" onClick={() => setShowMenu(false)}><X size={22}/></button>
      <nav aria-label="Menu principal">
        {sections.map(section => <div className="nav-group" key={section.label}>
          <p>{section.label}</p>
          {section.links.map(link => <a href={`#${link.id}`} key={link.id} aria-current={route === link.id ? 'page' : undefined} onClick={() => setShowMenu(false)}><link.icon size={18}/>{link.label}</a>)}
        </div>)}
      </nav>
      <a className="profile-link" href="#configuracoes" onClick={() => setShowMenu(false)}><span><UserRound size={19}/></span><strong>{profile.name || 'Meu perfil'}<small>{profile.name ? 'Preferências' : 'Personalizar'}</small></strong><ChevronDown size={15}/></a>
    </aside>
    {showMenu && <button className="backdrop" aria-label="Fechar menu de navegação" onClick={() => setShowMenu(false)}/>}
    <header className="topbar">
      <a className="brand mobile-brand" href="#hoje"><span><Leaf size={18}/></span>Meu Ritmo</a>
      <span className="topbar-location">{sections.flatMap(section => section.links).find(link => link.id === route)?.label}</span>
      <div className="row">
        <a className="icon-button" href="#rotina" aria-label="Lembretes" title="Lembretes"><Bell size={20}/></a>
        <button className="icon-button" aria-label={dark ? 'Ativar tema claro' : 'Ativar tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'} onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={20}/> : <Moon size={20}/>}</button>
      </div>
    </header>
    <main id="conteudo" tabIndex={-1}>
      {storageError && <p className="storage-warning" role="alert">{storageError}</p>}
      {update && <div className="storage-warning row"><span>Há uma nova versão disponível.</span><button onClick={() => { setUpdate(false); void applyServiceWorkerUpdate(); }}>Atualizar agora</button></div>}
      <Suspense fallback={<p role="status">Carregando…</p>}><Screen route={route}/></Suspense>
    </main>
    <nav className="mobile-nav" aria-label="Navegação rápida">
      {mobile.map(link => <a key={link.id} href={`#${link.id}`} aria-current={route === link.id ? 'page' : undefined}><link.icon size={21}/>{link.label}</a>)}
      <button aria-expanded={showMenu} onClick={() => setShowMenu(!showMenu)}><MenuIcon size={21}/>Mais</button>
    </nav>
    <ReminderMonitor/>
  </div>;
}

const root = createRoot(document.getElementById('root')!);
root.render(<p className="initial-loading" role="status">Carregando Meu Ritmo…</p>);
void initializeStore().then(() => root.render(<App/>));
