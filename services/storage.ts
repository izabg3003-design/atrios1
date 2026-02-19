import { Company, Budget, GlobalNotification, SupportMessage, Transaction, Coupon } from '../types';
import { syncToCloud, supabase } from './supabase';

const STORAGE_KEY_COMPANIES = 'atrios_companies';
const STORAGE_KEY_BUDGETS = 'atrios_budgets';
const STORAGE_KEY_PDF_COUNT = 'atrios_pdf_downloads';
const STORAGE_KEY_NOTIFICATIONS = 'atrios_notifications';
const STORAGE_KEY_MESSAGES = 'atrios_messages';
const STORAGE_KEY_TRANSACTIONS = 'atrios_transactions';
const STORAGE_KEY_COUPONS = 'atrios_coupons';

export const getStoredCompanies = (): Company[] => {
  const data = localStorage.getItem(STORAGE_KEY_COMPANIES);
  return data ? JSON.parse(data) : [];
};

export const saveCompany = (company: Company) => {
  const companies = getStoredCompanies();
  const index = companies.findIndex(c => c.id === company.id);
  if (index > -1) {
    companies[index] = company;
  } else {
    companies.push(company);
  }
  localStorage.setItem(STORAGE_KEY_COMPANIES, JSON.stringify(companies));
  
  // Sincronizar com Supabase
  syncToCloud('companies', company);
};

export const removeCompany = async (id: string) => {
  const companies = getStoredCompanies().filter(c => c.id !== id);
  localStorage.setItem(STORAGE_KEY_COMPANIES, JSON.stringify(companies));
  
  const allBudgetsStr = localStorage.getItem(STORAGE_KEY_BUDGETS);
  if (allBudgetsStr) {
    const allBudgets = JSON.parse(allBudgetsStr);
    const filteredBudgets = allBudgets.filter((b: Budget) => b.companyId !== id);
    localStorage.setItem(STORAGE_KEY_BUDGETS, JSON.stringify(filteredBudgets));
  }

  // Remover do Supabase
  await supabase.from('companies').delete().eq('id', id);
  await supabase.from('budgets').delete().eq('companyId', id);
};

export const getStoredBudgets = (companyId: string): Budget[] => {
  const data = localStorage.getItem(STORAGE_KEY_BUDGETS);
  const budgets: Budget[] = data ? JSON.parse(data) : [];
  return budgets.filter(b => b.companyId === companyId);
};

export const saveBudget = (budget: Budget) => {
  const data = localStorage.getItem(STORAGE_KEY_BUDGETS);
  const budgets: Budget[] = data ? JSON.parse(data) : [];
  const index = budgets.findIndex(b => b.id === budget.id);
  if (index > -1) {
    budgets[index] = budget;
  } else {
    budgets.push(budget);
  }
  localStorage.setItem(STORAGE_KEY_BUDGETS, JSON.stringify(budgets));

  // Sincronizar com Supabase
  syncToCloud('budgets', budget);
};

export const getPdfDownloadCount = (companyId: string): number => {
  const data = localStorage.getItem(STORAGE_KEY_PDF_COUNT);
  const counts = data ? JSON.parse(data) : {};
  return counts[companyId] || 0;
};

export const incrementPdfDownloadCount = (companyId: string) => {
  const data = localStorage.getItem(STORAGE_KEY_PDF_COUNT);
  const counts = data ? JSON.parse(data) : {};
  counts[companyId] = (counts[companyId] || 0) + 1;
  localStorage.setItem(STORAGE_KEY_PDF_COUNT, JSON.stringify(counts));
};

export const getGlobalNotifications = (): GlobalNotification[] => {
  const data = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS);
  return data ? JSON.parse(data) : [];
};

export const saveGlobalNotifications = (notifications: GlobalNotification[]) => {
  localStorage.setItem(STORAGE_KEY_NOTIFICATIONS, JSON.stringify(notifications));
  notifications.forEach(n => syncToCloud('notifications', n));
};

export const getMessages = (companyId?: string): SupportMessage[] => {
  const data = localStorage.getItem(STORAGE_KEY_MESSAGES);
  const messages: SupportMessage[] = data ? JSON.parse(data) : [];
  if (companyId) {
    return messages.filter(m => m.companyId === companyId);
  }
  return messages;
};

export const saveMessage = (message: SupportMessage) => {
  const messages = getMessages();
  messages.push(message);
  localStorage.setItem(STORAGE_KEY_MESSAGES, JSON.stringify(messages));
  
  syncToCloud('messages', message);
};

export const markMessagesAsRead = async (companyId: string, role: 'user' | 'master') => {
  const data = localStorage.getItem(STORAGE_KEY_MESSAGES);
  if (!data) return;
  const messages: SupportMessage[] = JSON.parse(data);
  const updated = messages.map(m => {
    if (m.companyId === companyId && m.senderRole !== role) {
      return { ...m, read: true };
    }
    return m;
  });
  localStorage.setItem(STORAGE_KEY_MESSAGES, JSON.stringify(updated));

  await supabase.from('messages')
    .update({ read: true })
    .eq('companyId', companyId)
    .neq('senderRole', role);
};

export const getTransactions = (): Transaction[] => {
  const data = localStorage.getItem(STORAGE_KEY_TRANSACTIONS);
  return data ? JSON.parse(data) : [];
};

export const saveTransaction = (tx: Transaction) => {
  const txs = getTransactions();
  txs.push(tx);
  localStorage.setItem(STORAGE_KEY_TRANSACTIONS, JSON.stringify(txs));
  
  syncToCloud('transactions', tx);
};

export const getCoupons = (): Coupon[] => {
  const data = localStorage.getItem(STORAGE_KEY_COUPONS);
  return data ? JSON.parse(data) : [];
};

export const saveCoupon = (coupon: Coupon) => {
  const coupons = getCoupons();
  coupons.push(coupon);
  localStorage.setItem(STORAGE_KEY_COUPONS, JSON.stringify(coupons));
  
  syncToCloud('coupons', coupon);
};

export const removeCoupon = async (id: string) => {
  const coupons = getCoupons().filter(c => c.id !== id);
  localStorage.setItem(STORAGE_KEY_COUPONS, JSON.stringify(coupons));
  await supabase.from('coupons').delete().eq('id', id);
};

/**
 * Baixa todos os dados da nuvem para o dispositivo local.
 * Essencial para logins em novos navegadores ou após limpeza de cache.
 */
export const hydrateLocalData = async (companyId: string) => {
  try {
    // 1. Hidratar Empresa (Configurações e Plano)
    const { data: companyData } = await supabase.from('companies').select('*').eq('id', companyId).single();
    if (companyData) {
      const companies = getStoredCompanies();
      const idx = companies.findIndex(c => c.id === companyId);
      if (idx > -1) companies[idx] = companyData;
      else companies.push(companyData);
      localStorage.setItem(STORAGE_KEY_COMPANIES, JSON.stringify(companies));
    }

    // 2. Hidratar Orçamentos
    const { data: budgets } = await supabase.from('budgets').select('*').eq('companyId', companyId);
    if (budgets) {
      const localBudgetsStr = localStorage.getItem(STORAGE_KEY_BUDGETS);
      let localBudgets = localBudgetsStr ? JSON.parse(localBudgetsStr) : [];
      const filteredLocal = localBudgets.filter((b: Budget) => b.companyId !== companyId);
      localStorage.setItem(STORAGE_KEY_BUDGETS, JSON.stringify([...filteredLocal, ...budgets]));
    }

    // 3. Hidratar Mensagens de Suporte
    const { data: messages } = await supabase.from('messages').select('*').eq('companyId', companyId);
    if (messages) {
      const localMsgsStr = localStorage.getItem(STORAGE_KEY_MESSAGES);
      let localMsgs = localMsgsStr ? JSON.parse(localMsgsStr) : [];
      const filteredLocal = localMsgs.filter((m: SupportMessage) => m.companyId !== companyId);
      localStorage.setItem(STORAGE_KEY_MESSAGES, JSON.stringify([...filteredLocal, ...messages]));
    }
  } catch (err) {
    console.error("Erro crítico na hidratação de dados remotos:", err);
  }
};