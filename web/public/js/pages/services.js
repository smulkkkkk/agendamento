import { createCrudPage } from './crud.js';
import { currency, duration, escapeHtml } from '../format.js';
import { statusBadge } from '../ui.js';

export const renderServices = createCrudPage({
  resource: 'services',
  title: 'Servicos',
  subtitle: 'Catalogo de servicos com duracao e preco',
  newLabel: 'Novo servico',
  newTitle: 'Novo servico',
  editTitle: 'Editar servico',
  searchPlaceholder: 'Buscar por nome ou descricao',
  activeFilter: true,
  emptyTitle: 'Nenhum servico cadastrado',
  emptyDescription: 'Cadastre os servicos oferecidos para montar a agenda.',
  createdMessage: 'Servico cadastrado com sucesso',
  updatedMessage: 'Servico atualizado com sucesso',
  deletedMessage: 'Servico excluido',
  deleteTitle: 'Excluir servico',
  deleteMessage: (item) => `Deseja excluir o servico ${item.name}? Agendamentos anteriores continuam no historico.`,
  columns: [
    {
      label: 'Servico',
      render: (item) => `<span class="cell-main">${escapeHtml(item.name)}</span><span class="cell-sub">${escapeHtml(item.description ?? '')}</span>`,
    },
    { label: 'Duracao', render: (item) => duration(item.durationMinutes) },
    { label: 'Preco', className: 'num', render: (item) => currency(item.price) },
    { label: 'Status', render: (item) => statusBadge(item.active ? 'active' : 'inactive', item.active ? 'Ativo' : 'Inativo') },
  ],
  fields: [
    { name: 'name', label: 'Nome do servico', required: true, full: true, maxLength: 100, placeholder: 'Ex.: Corte feminino' },
    { name: 'description', label: 'Descricao', type: 'textarea', full: true, maxLength: 500, placeholder: 'Detalhes do que esta incluso' },
    { name: 'durationMinutes', label: 'Duracao (minutos)', type: 'number', required: true, min: 15, max: 480, step: 5, default: 30, hint: 'Entre 15 e 480 minutos' },
    { name: 'price', label: 'Preco (R$)', type: 'number', required: true, min: 0, step: '0.01', placeholder: '0,00' },
    { name: 'active', label: 'Disponibilidade', type: 'switch', switchLabel: 'Ativo para agendamentos', default: true, full: true },
  ],
});
