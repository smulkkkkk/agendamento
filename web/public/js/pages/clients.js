import { createCrudPage } from './crud.js';
import { escapeHtml, shortDate, todayISO } from '../format.js';

export const renderClients = createCrudPage({
  resource: 'clients',
  title: 'Clientes',
  subtitle: 'Cadastro e historico de contato dos clientes',
  newLabel: 'Novo cliente',
  newTitle: 'Novo cliente',
  editTitle: 'Editar cliente',
  searchPlaceholder: 'Buscar por nome, e-mail ou telefone',
  emptyTitle: 'Nenhum cliente cadastrado',
  emptyDescription: 'Cadastre o primeiro cliente para comecar a agendar.',
  createdMessage: 'Cliente cadastrado com sucesso',
  updatedMessage: 'Cliente atualizado com sucesso',
  deletedMessage: 'Cliente excluido',
  deleteTitle: 'Excluir cliente',
  deleteMessage: (item) => `Deseja excluir ${item.name}? Os agendamentos existentes serao mantidos no historico.`,
  columns: [
    {
      label: 'Cliente',
      render: (item) => `<span class="cell-main">${escapeHtml(item.name)}</span><span class="cell-sub">${escapeHtml(item.email)}</span>`,
    },
    { label: 'Telefone', render: (item) => `<span class="mono">${escapeHtml(item.phone)}</span>` },
    { label: 'CPF', render: (item) => (item.document ? `<span class="mono">${escapeHtml(item.document)}</span>` : '<span class="text-muted">Nao informado</span>') },
    { label: 'Nascimento', render: (item) => (item.birthDate ? shortDate(item.birthDate) : '<span class="text-muted">Nao informado</span>') },
    { label: 'Cliente desde', render: (item) => new Date(item.createdAt).toLocaleDateString('pt-BR') },
  ],
  fields: [
    { name: 'name', label: 'Nome completo', required: true, full: true, maxLength: 120, placeholder: 'Ex.: Maria da Silva' },
    { name: 'email', label: 'E-mail', type: 'email', required: true, maxLength: 160, placeholder: 'nome@email.com' },
    { name: 'phone', label: 'Telefone', type: 'tel', required: true, mask: 'phone', inputMode: 'numeric', placeholder: '(11) 98765-4321' },
    { name: 'document', label: 'CPF', mask: 'cpf', inputMode: 'numeric', placeholder: '000.000.000-00' },
    { name: 'birthDate', label: 'Data de nascimento', type: 'date', max: todayISO },
    { name: 'notes', label: 'Observacoes', type: 'textarea', full: true, maxLength: 500, placeholder: 'Preferencias, alergias, observacoes de atendimento' },
  ],
});
