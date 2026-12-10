import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Layers,
  SlidersHorizontal,
  Plus,
  ShieldCheck,
  ChevronRight,
  ShoppingCart,
  ClipboardList,
  Wallet,
  Menu,
  ArrowLeftRight,
  CalendarClock,
  Cloud,
  Sparkles,
  MessageCircleQuestion
} from 'lucide-react';
import { SYNC_TEXT, syncLabel, useCloudUser, useSyncState } from '../data/cloudSession';
import { settingsService } from '../data/services';
import { DropdownMenu } from './ui';
import { Modal } from './Modal';
import type { Settings } from '../types';

interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: React.ReactNode;
  group: string;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Visão geral', path: '/', icon: <LayoutDashboard size={22} />, group: 'Dia a dia', end: true },
  { id: 'orders', label: 'Pedidos', path: '/orders', icon: <ShoppingBag size={22} />, group: 'Dia a dia' },
  { id: 'products', label: 'Produtos', path: '/products', icon: <Package size={22} />, group: 'Dia a dia' },
  { id: 'stock', label: 'Estoque', path: '/stock', icon: <Layers size={22} />, group: 'Dia a dia' },
  { id: 'croche', label: 'Crochê', path: '/croche', icon: <Sparkles size={22} />, group: 'Dia a dia' },
  { id: 'finance', label: 'Financeiro', path: '/financeiro', icon: <Wallet size={22} />, group: 'Dia a dia' },
  { id: 'consultor', label: 'Consultor', path: '/consultor', icon: <MessageCircleQuestion size={22} />, group: 'Sistema' },
  { id: 'settings', label: 'Configurações', path: '/settings', icon: <SlidersHorizontal size={22} />, group: 'Sistema' }
];

const daysSince = (d?: Date): number | null =>
  d ? Math.floor((Date.now() - new Date(d).getTime()) / 86400000) : null;

/** Menu lateral (desktop) e trilho de ícones (tablet). No celular some e entra a barra inferior. */
export const SideNavigation: React.FC = () => {
  const [settings, setSettings] = useState<Settings | null>(null);
  const location = useLocation();

  useEffect(() => {
    settingsService.get().then(s => setSettings(s ?? null));
  }, [location.pathname]);

  const groups = Array.from(new Set(NAV_ITEMS.map(n => n.group)));
  const days = daysSince(settings?.lastBackupDate);
  const cloudUser = useCloudUser();
  const sync = useSyncState();

  return (
    <aside className="nav" aria-label="Menu principal">
      <Link className="nav-brand" to="/">
        <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="" width={44} height={44} />
        <div>
          <span className="name">LaPoli</span>
          <span className="tag">Gestão do ateliê</span>
        </div>
      </Link>
      {groups.map(g => (
        <React.Fragment key={g}>
          <div className="nav-group">{g}</div>
          {NAV_ITEMS.filter(n => n.group === g).map(n => (
            <NavLink key={n.id} to={n.path} end={n.end} className="nav-item" aria-label={n.label}>
              {n.icon}
              <span>{n.label}</span>
            </NavLink>
          ))}
        </React.Fragment>
      ))}
      <div className="nav-spacer" />
      {cloudUser?.isLoggedIn ? (
        <div className="nav-foot">
          <strong>
            <Cloud size={16} />
            Dados na nuvem
          </strong>
          {SYNC_TEXT[syncLabel(sync)]}.
        </div>
      ) : (
        <div className="nav-foot">
          <strong>
            <ShieldCheck size={16} />
            Dados só neste aparelho
          </strong>
          {days === null ? 'Você ainda não fez backup.' : days === 0 ? 'Backup feito hoje.' : `Último backup há ${days} dia${days === 1 ? '' : 's'}.`}
          <Link className="btn btn-secondary btn-sm" to="/settings">
            {cloudUser ? 'Entrar ou fazer backup' : 'Fazer backup'}
          </Link>
        </div>
      )}
    </aside>
  );
};

const MORE_ITEMS = [
  { to: '/consultor', label: 'Consultor', desc: 'Pergunte sobre pedidos, dinheiro, estoque e como usar', icon: <MessageCircleQuestion size={22} /> },
  { to: '/croche', label: 'Crochê', desc: 'Receita passo a passo, glossário e referências', icon: <Sparkles size={22} /> },
  { to: '/financeiro', label: 'Financeiro', desc: 'Caixa e resultado do mês', icon: <Wallet size={22} /> },
  { to: '/financeiro/contas', label: 'A pagar e a receber', desc: 'Contas e saldos de clientes', icon: <CalendarClock size={22} /> },
  { to: '/financeiro/movimentacoes', label: 'Movimentações', desc: 'Todas as entradas e saídas', icon: <ArrowLeftRight size={22} /> },
  { to: '/settings', label: 'Configurações e backup', desc: 'Valores padrão, senha e cópia dos dados', icon: <SlidersHorizontal size={22} /> }
];

/** Barra inferior do celular: 4 áreas do dia a dia + Mais (Financeiro e Configurações). */
export const BottomNavigation: React.FC = () => {
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const tabs = [
    { to: '/', label: 'Início', icon: <LayoutDashboard size={24} />, end: true },
    { to: '/orders', label: 'Pedidos', icon: <ShoppingBag size={24} /> },
    { to: '/products', label: 'Produtos', icon: <Package size={24} /> },
    { to: '/stock', label: 'Estoque', icon: <Layers size={24} /> }
  ];
  const inMore = MORE_ITEMS.some(i => location.pathname.startsWith(i.to));
  return (
    <>
      <nav className="tabbar" aria-label="Menu principal">
        {tabs.map(t => (
          <NavLink key={t.to} to={t.to} end={t.end} className="tab">
            {t.icon}
            {t.label}
          </NavLink>
        ))}
        <button type="button" className={`tab ${inMore ? 'active' : ''}`} aria-haspopup="dialog" onClick={() => setMoreOpen(true)}>
          <Menu size={24} />
          Mais
        </button>
      </nav>
      <Modal isOpen={moreOpen} onClose={() => setMoreOpen(false)} title="Mais" size="sm">
        <nav className="more-links" aria-label="Mais opções">
          {MORE_ITEMS.map(i => (
            <NavLink key={i.to} to={i.to} end className="more-link" onClick={() => setMoreOpen(false)}>
              <span className="ic">{i.icon}</span>
              <span className="grow">
                <b>{i.label}</b>
                <span className="small muted">{i.desc}</span>
              </span>
              <ChevronRight size={18} />
            </NavLink>
          ))}
        </nav>
      </Modal>
    </>
  );
};

const CRUMB_LABELS: Record<string, string> = {
  orders: 'Pedidos',
  products: 'Produtos',
  stock: 'Estoque',
  financeiro: 'Financeiro',
  movimentacoes: 'Movimentações',
  contas: 'A pagar e a receber',
  settings: 'Configurações',
  croche: 'Crochê',
  receita: 'Receita',
  etiqueta: 'Etiqueta',
  glossario: 'Glossário',
  referencias: 'Referências',
  'contar-na-foto': 'Contar na foto',
  consultor: 'Consultor',
  pedido: 'Pedido',
  produto: 'Produto',
  new: 'Novo',
  edit: 'Editar'
};

/** Barra superior: onde estou, "Novo" e o aviso de que os dados ficam no aparelho. */
export const Topbar: React.FC = () => {
  const location = useLocation();
  const cloudUser = useCloudUser();
  const label = syncLabel(useSyncState());
  const navigate = useNavigate();
  const parts = location.pathname.split('/').filter(Boolean);

  const crumbs: { label: string; to?: string }[] = [{ label: 'Visão geral', to: parts.length ? '/' : undefined }];
  let acc = '';
  parts.forEach((p, i) => {
    acc += `/${p}`;
    // ids de produto/pedido não são legíveis: viram "Detalhes"; o material mostra o próprio nome
    const label = CRUMB_LABELS[p] ?? (parts[i - 1] === 'stock' ? decodeURIComponent(p).replace(/^./, c => c.toUpperCase()) : 'Detalhes');
    crumbs.push({ label, to: i < parts.length - 1 ? acc : undefined });
  });

  return (
    <header className="topbar">
      <Link className="topbar-title" to="/">
        <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="" width={34} height={34} />
        LaPoli
      </Link>
      <nav className="crumbs" aria-label="Você está em">
        {crumbs.map((c, i) => (
          <React.Fragment key={i}>
            {i > 0 && (
              <span className="sep">
                <ChevronRight size={14} />
              </span>
            )}
            {c.to ? <Link to={c.to}>{c.label}</Link> : <span className="here">{c.label}</span>}
          </React.Fragment>
        ))}
      </nav>
      <div className="topbar-spacer" />
      {cloudUser?.isLoggedIn ? (
        <Link className={`device-pill sync-${label}`} to="/settings" title={`Conectado como ${cloudUser.email}`}>
          <span className="dot" />
          <span className="long">{SYNC_TEXT[label]}</span>
          <span className="short">{label === 'ok' ? 'Na nuvem' : label === 'offline' ? 'Sem internet' : label === 'error' ? 'Erro' : 'Sincronizando'}</span>
        </Link>
      ) : (
        <span className="device-pill" title="Os dados ficam armazenados somente neste aparelho">
          <span className="dot" />
          <span className="long">Funciona sem internet · dados neste aparelho</span>
          <span className="short">Neste aparelho</span>
        </span>
      )}
      <Link className="btn btn-ghost btn-icon btn-sm topbar-ask" to="/consultor" aria-label="Consultor: pergunte ao app" title="Consultor: pergunte ao app">
        <MessageCircleQuestion size={20} />
      </Link>
      <DropdownMenu
        label="Criar novo"
        triggerClassName="btn btn-primary btn-sm"
        trigger={
          <>
            <Plus size={18} />
            <span className="hide-sm">Novo</span>
          </>
        }
        items={[
          { label: 'Novo pedido', icon: <ShoppingBag size={18} />, onSelect: () => navigate('/orders/new') },
          { label: 'Cadastrar produto', icon: <Package size={18} />, onSelect: () => navigate('/products/new') },
          { label: 'Registrar compra de material', icon: <ShoppingCart size={18} />, onSelect: () => navigate('/stock?new=1') },
          { label: 'Ver lista de compras', icon: <ClipboardList size={18} />, onSelect: () => navigate('/stock?tab=compras') }
        ]}
      />
    </header>
  );
};
