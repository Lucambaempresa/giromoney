import { User, Building2, Landmark, ShieldCheck } from 'lucide-react';

export type AccountType = 'particular' | 'mpme' | 'financiador' | 'seguradora' | 'empresa' | 'banco';

export interface PerfilConfig {
  id: AccountType;
  titulo: string;
  descricao: string;
  resumo: string;
  icon: typeof User;
}

export const PERFIS: PerfilConfig[] = [
  {
    id: 'particular',
    titulo: 'Particular',
    descricao: 'Pessoa física. Simula crédito, acompanha o teu perfil financeiro e prepara-te para pedir capital.',
    resumo: 'Simula e acompanha o teu perfil financeiro.',
    icon: User,
  },
  {
    id: 'mpme',
    titulo: 'MPME',
    descricao: 'Empresas e PMEs. Envia o SAF-T, recebe o Score Aptus, analisa a sua capacidade e pede capital de giro aos financiadores.',
    resumo: 'Recebe score, mostra capacidade e pede crédito.',
    icon: Building2,
  },
  {
    id: 'financiador',
    titulo: 'Financiador',
    descricao: 'Instituições bancárias e financeiras. Avaliam a capacidade das PMEs, o score e o fluxo do dinheiro antes de decidir.',
    resumo: 'Analisa dossiers validados e decide com rigor.',
    icon: Landmark,
  },
  {
    id: 'seguradora',
    titulo: 'Seguradora',
    descricao: 'Companhias de seguros. Avaliam a capacidade da empresa e o risco para propor coberturas melhores e mais adequadas.',
    resumo: 'Analisa risco, score e atividade para cobrir melhor.',
    icon: ShieldCheck,
  },
];

export const isNifValido = (v: string) => /^\d{9,14}$/.test(v.replace(/\D/g, ''));
export const isTelefoneValido = (v: string) => v.replace(/\D/g, '').length >= 9;
export const isEmailValido = (v: string) => /^\S+@\S+\.\S+$/.test(v.trim());
const DOMINIOS_EMAIL_PESSOAL = new Set([
  'gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.co.uk', 'outlook.com', 'outlook.pt',
  'live.com', 'live.pt', 'msn.com', 'yahoo.com', 'yahoo.co.uk', 'yahoo.fr', 'ymail.com',
  'icloud.com', 'me.com', 'mac.com', 'aol.com', 'protonmail.com', 'proton.me', 'pm.me',
  'tutanota.com', 'tuta.io', 'gmx.com', 'gmx.net', 'mail.com', 'fastmail.com', 'fastmail.fm',
  'zoho.com', 'yandex.com', 'yandex.ru', 'mail.ru', 'qq.com', '163.com', '126.com',
]);

export const isEmailInstitucional = (v: string) => {
  if (!isEmailValido(v)) return false;
  const dominio = v.trim().toLowerCase().split('@')[1];
  return !Array.from(DOMINIOS_EMAIL_PESSOAL).some(pessoal => dominio === pessoal || dominio.endsWith(`.${pessoal}`));
};
