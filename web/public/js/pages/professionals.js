import { createCrudPage } from './crud.js';
import { escapeHtml } from '../format.js';
import { statusBadge } from '../ui.js';

export const renderProfessionals = createCrudPage({
  resource: 'professionals',
  title: 'Profissionais',
  subtitle: 'Equipe disponivel para atendimento',
  newLabel: 'Novo profissional',
  newTitle: 'Novo profissional',
  editTitle: 'Editar profissional',
  searchPlaceholder: 'Buscar por nome, e-mail ou especialidade',
  activeFilter: true,
  emptyTitle: 'Nenhum profissional cadastrado',
  emptyDescription: 'Cadastre a equipe para liberar horarios na agenda.',
  createdMessage: 'Profissional cadastrado com sucesso',
  updatedMessage: 'Profissional atualizado com sucesso',
  deletedMessage: 'Profissional excluido',
  deleteTitle: 'Excluir profissional',
  deleteMessage: (item) => `Deseja excluir ${item.name}? Para apenas impedir novos agendamentos, prefira desativar o cadastro.`,
  columns: [
    {
      label: 'Profissional',
      render: (item) => `<span class="cell-main">${escapeHtml(item.name)}</span><span class="cell-sub">${escapeHtml(item.email)}</span>`,
    },
    { label: 'Especialidade', render: (item) => escapeHtml(item.specialty) },
    { label: 'Telefone', render: (item) => `<span class="mono">${escapeHtml(item.phone)}</span>` },
    { label: 'Status', render: (item) => statusBadge(item.active ? 'active' : 'inactive', item.active ? 'Ativo' : 'Inativo') },
  ],
  fields: [
    { name: 'name', label: 'Nome completo', required: true, full: true, maxLength: 120, placeholder: 'Ex.: Ana Ribeiro' },
    { name: 'email', label: 'E-mail', type: 'email', required: true, maxLength: 160, placeholder: 'nome@empresa.com' },
    { name: 'phone', label: 'Telefone', type: 'tel', required: true, mask: 'phone', inputMode: 'numeric', placeholder: '(11) 98765-4321' },
    { name: 'specialty', label: 'Especialidade', required: true, maxLength: 80, placeholder: 'Ex.: Cabeleireira' },
    { name: 'active', label: 'Disponibilidade', type: 'switch', switchLabel: 'Ativo para agendamentos', default: true },
  ],
});
