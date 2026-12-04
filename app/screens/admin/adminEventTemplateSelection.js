import { adminIdentifier } from '../../services/adminEventsService';

const templateProblems = {
  EXPERIENCE_TEMPLATE_NOT_FOUND: 'O modelo selecionado não está mais disponível. Consulte o catálogo novamente.',
  EXPERIENCE_TEMPLATE_ARCHIVED: 'O modelo foi arquivado. Selecione outro modelo ativo.',
  EXPERIENCE_TEMPLATE_ALREADY_LINKED: 'Este modelo já foi usado neste evento.',
};

export function eventTemplateProblem(error) {
  return Object.hasOwn(templateProblems, error?.code) ? templateProblems[error.code] : null;
}

export function prepareEventTemplate(template, items) {
  const templateId = adminIdentifier(template.id).toLowerCase();
  if (template.archivedAt !== null) throw new Error(templateProblems.EXPERIENCE_TEMPLATE_ARCHIVED);
  if (items.some(item => item.templateId === templateId)) throw new Error(templateProblems.EXPERIENCE_TEMPLATE_ALREADY_LINKED);
  return { templateId, value: template.name };
}
