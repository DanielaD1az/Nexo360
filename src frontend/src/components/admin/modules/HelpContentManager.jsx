import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  History,
  CheckCircle2,
  AlertCircle,
  Archive,
  Edit,
  RotateCcw,
  Loader2,
  RefreshCw,
  X,
  FileText,
  Clock,
  Sparkles,
  ArrowUp,
  ArrowDown,
  Trash2,
  Eye,
  Code,
  Link2,
  HelpCircle,
  Tag,
  FileCheck,
} from 'lucide-react';
import { api } from '@services/api';
import { Badge } from '@components/ui/Badge';
import { Button } from '@components/ui/Button';
import { Modal } from '@components/ui/Modal';
import { sanitizeArticleHtml } from '../../../utils/sanitizeHtml';

const STATUS_LABELS = {
  published: { label: 'Publicado', variant: 'success', border: 'border-emerald-300 text-emerald-900 bg-emerald-50' },
  draft: { label: 'Borrador', variant: 'warning', border: 'border-amber-300 text-amber-900 bg-amber-50' },
  archived: { label: 'Archivado', variant: 'secondary', border: 'border-neutral-300 text-neutral-700 bg-neutral-100' },
};

export const CANONICAL_CATEGORIES = [
  { key: 'admision-matricula', label: 'Admisión y Matrícula' },
  { key: 'orientacion-nuevos', label: 'Orientación Estudiantes Nuevos' },
  { key: 'vida-academica', label: 'Vida Académica' },
  { key: 'beneficios-estudiantiles', label: 'Beneficios Estudiantiles' },
  { key: 'pagos-deudas', label: 'Pagos y Deudas' },
  { key: 'servicios-digitales', label: 'Servicios Digitales' },
  { key: 'titulados', label: 'Titulados' },
  { key: 'convivencia-inclusion', label: 'Convivencia, Inclusión y Equidad de Género' },
  { key: 'sostenedor', label: 'Sostenedor' },
];

function formatStepsToText(steps) {
  if (!Array.isArray(steps)) return '';
  return steps
    .map((s, idx) => {
      if (typeof s === 'string') return s;
      if (typeof s === 'object' && s !== null) {
        if (s.title && s.instruction && s.title !== s.instruction) {
          return `${s.title}: ${s.instruction}`;
        }
        return s.instruction || s.title || `Paso ${idx + 1}`;
      }
      return String(s);
    })
    .join('\n');
}

function parseStepsFromText(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0 && colonIdx < line.length - 1) {
        return {
          stepNumber: idx + 1,
          title: line.slice(0, colonIdx).trim(),
          instruction: line.slice(colonIdx + 1).trim(),
        };
      }
      return {
        stepNumber: idx + 1,
        title: `Paso ${idx + 1}`,
        instruction: line,
      };
    });
}

export const HelpContentManager = ({ isAdmin, isCoordinator, getVoiceProps = () => ({}), announce = () => {} }) => {
  const [procedures, setProcedures] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState(null);

  // Modal Crear / Editar
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingProcedure, setEditingProcedure] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [activeEditorTab, setActiveEditorTab] = useState('general'); // 'general' | 'articles' | 'steps' | 'metadata'

  // Sub-editor de Artículos
  const [activeArticleIndex, setActiveArticleIndex] = useState(null);
  const [articlePreviewMode, setArticlePreviewMode] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    procedureId: '',
    title: '',
    categoryKey: CANONICAL_CATEGORIES[0].key,
    categoryTitle: CANONICAL_CATEGORIES[0].label,
    description: '',
    purpose: '',
    destinationPortal: 'Portal Institucional Duoc UC',
    stepsText: '',
    requirementsText: '',
    documentsText: '',
    rawInstructions: '',
    officialUrl: '',
    estimatedDays: '',
    isPaedisPriority: false,
    paedisTip: '',
    articles: [],
    faqs: [],
    intentTagsText: '',
    aliasesText: '',
    changeReason: '',
  });

  // Modal Historial / Rollback
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [isRollingBack, setIsRollingBack] = useState(false);

  const fetchProcedures = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await api.getAdminProcedures(statusFilter === 'all' ? '' : statusFilter);
      if (res && res.success && Array.isArray(res.data)) {
        setProcedures(res.data);
        setLoadError(null);
      } else {
        setProcedures([]);
        setLoadError(res?.message || 'No fue posible cargar el catálogo editorial.');
      }
    } catch (err) {
      console.error('[HelpContentManager] Error cargando trámites:', err);
      setProcedures([]);
      setLoadError('Error de conexión al cargar trámites.');
      setFeedback({ type: 'error', text: 'No fue posible conectar con el catálogo editorial.' });
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchProcedures();
  }, [fetchProcedures]);

  const filteredProcedures = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return procedures.filter((p) => {
      const matchesSearch =
        !term ||
        p.title?.toLowerCase().includes(term) ||
        p.procedureId?.toLowerCase().includes(term) ||
        p.categoryTitle?.toLowerCase().includes(term) ||
        p.categoryKey?.toLowerCase().includes(term) ||
        p.category?.toLowerCase().includes(term);
      return matchesSearch;
    });
  }, [procedures, searchTerm]);

  const handleOpenCreate = () => {
    setEditingProcedure(null);
    setActiveEditorTab('general');
    setActiveArticleIndex(null);
    setArticlePreviewMode(false);
    setFormData({
      procedureId: '',
      title: '',
      categoryKey: CANONICAL_CATEGORIES[0].key,
      categoryTitle: CANONICAL_CATEGORIES[0].label,
      description: '',
      purpose: '',
      destinationPortal: 'Portal Institucional Duoc UC',
      stepsText: '',
      requirementsText: '',
      documentsText: '',
      rawInstructions: '',
      officialUrl: '',
      estimatedDays: '',
      isPaedisPriority: false,
      paedisTip: '',
      articles: [],
      faqs: [],
      intentTagsText: '',
      aliasesText: '',
      changeReason: 'Creación inicial de trámite institucional',
    });
    setIsEditorOpen(true);
    announce('Formulario para crear nuevo trámite abierto', 'polite');
  };

  const handleOpenEdit = (proc) => {
    setEditingProcedure(proc);
    setActiveEditorTab('general');
    setActiveArticleIndex(null);
    setArticlePreviewMode(false);
    const catMatch = CANONICAL_CATEGORIES.find(
      (c) => c.key === proc.categoryKey || c.label === proc.categoryTitle || c.label === proc.category
    );
    const initialCatKey = proc.categoryKey || (catMatch ? catMatch.key : CANONICAL_CATEGORIES[0].key);
    const initialCatTitle = (catMatch ? catMatch.label : proc.categoryTitle) || CANONICAL_CATEGORIES[0].label;

    setFormData({
      procedureId: proc.procedureId,
      title: proc.title || '',
      categoryKey: initialCatKey,
      categoryTitle: initialCatTitle,
      description: proc.description || '',
      purpose: proc.purpose || '',
      destinationPortal: proc.destinationPortal || 'Portal Institucional Duoc UC',
      stepsText: formatStepsToText(proc.steps),
      requirementsText: Array.isArray(proc.requirements) ? proc.requirements.join('\n') : '',
      documentsText: Array.isArray(proc.documents) ? proc.documents.join('\n') : '',
      rawInstructions: proc.rawInstructions || '',
      officialUrl: proc.officialUrl || '',
      estimatedDays: proc.estimatedDays !== undefined && proc.estimatedDays !== null ? proc.estimatedDays : '',
      isPaedisPriority: Boolean(proc.isPaedisPriority),
      paedisTip: proc.paedisTip || '',
      articles: Array.isArray(proc.articles) ? JSON.parse(JSON.stringify(proc.articles)) : [],
      faqs: Array.isArray(proc.faqs) ? JSON.parse(JSON.stringify(proc.faqs)) : [],
      intentTagsText: Array.isArray(proc.intentTags) ? proc.intentTags.join(', ') : '',
      aliasesText: Array.isArray(proc.aliases) ? proc.aliases.join(', ') : '',
      changeReason: '',
    });
    setIsEditorOpen(true);
    announce(`Editando trámite: ${proc.title}`, 'polite');
  };

  const handleSaveProcedure = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      setFeedback({ type: 'error', text: 'El título del trámite es obligatorio.' });
      return;
    }
    if (!editingProcedure && !formData.procedureId.trim()) {
      setFeedback({ type: 'error', text: 'El identificador único (ID) es obligatorio.' });
      return;
    }

    setIsSaving(true);
    try {
      const steps = parseStepsFromText(formData.stepsText);
      const requirements = formData.requirementsText
        .split('\n')
        .map((r) => r.trim())
        .filter(Boolean);
      const documents = formData.documentsText
        .split('\n')
        .map((d) => d.trim())
        .filter(Boolean);
      const aliases = formData.aliasesText
        .split(',')
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean);
      const intentTags = formData.intentTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const catMeta = CANONICAL_CATEGORIES.find((c) => c.key === formData.categoryKey);
      const categoryKey = formData.categoryKey;
      const categoryTitle = catMeta ? catMeta.label : formData.categoryTitle;

      const payload = {
        title: formData.title.trim(),
        categoryKey,
        categoryTitle,
        category: categoryTitle,
        description: formData.description.trim() || formData.purpose.trim() || formData.title.trim(),
        purpose: formData.purpose.trim(),
        destinationPortal: formData.destinationPortal.trim(),
        steps,
        requirements,
        documents,
        rawInstructions: formData.rawInstructions.trim() || formatStepsToText(steps) || formData.stepsText.trim(),
        officialUrl: formData.officialUrl.trim(),
        estimatedDays: (formData.estimatedDays !== null && formData.estimatedDays !== '' && Number(formData.estimatedDays) >= 0) ? Number(formData.estimatedDays) : null,
        isPaedisPriority: formData.isPaedisPriority,
        paedisTip: formData.paedisTip.trim(),
        articles: formData.articles,
        faqs: formData.faqs,
        aliases,
        intentTags,
        changeSummary: formData.changeReason.trim() || (editingProcedure ? 'Actualización editorial de contenido' : 'Creación de trámite'),
        expectedVersion: editingProcedure ? editingProcedure.version : undefined,
      };

      let res;
      if (!editingProcedure) {
        payload.procedureId = formData.procedureId.trim();
        res = await api.createAdminProcedure(payload);
      } else {
        res = await api.updateAdminProcedure(editingProcedure.procedureId, payload);
      }

      if (!res || !res.success) {
        if (res?.status === 409 || res?.code === 'VERSION_CONFLICT') {
          setFeedback({
            type: 'error',
            text: res?.message || 'Conflicto de concurrencia: El trámite fue modificado por otro editor. Por favor refresca antes de guardar.',
          });
          return;
        }
        setFeedback({
          type: 'error',
          text: res?.message || 'Error al guardar los cambios editoriales.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        text: !editingProcedure
          ? `Trámite '${payload.title}' creado exitosamente en borrador.`
          : `Trámite '${payload.title}' actualizado a versión incrementada v${res.data?.version || ''}.`,
      });
      setIsEditorOpen(false);
      fetchProcedures();
    } catch (err) {
      console.error('[HelpContentManager] Error guardando trámite:', err);
      setFeedback({ type: 'error', text: err.message || 'Error al guardar cambios editoriales.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddArticle = () => {
    const newArt = {
      id: `art-${Date.now()}`,
      title: `Nuevo Artículo ${formData.articles.length + 1}`,
      summary: '',
      body: '<p>Redacta aquí las instrucciones o antecedentes oficiales del artículo...</p>',
      url: '',
      externalLinks: [],
      isWithdrawn: false,
    };
    const nextList = [...formData.articles, newArt];
    setFormData((prev) => ({ ...prev, articles: nextList }));
    setActiveArticleIndex(nextList.length - 1);
    setArticlePreviewMode(false);
  };

  const handleUpdateArticle = (index, field, value) => {
    setFormData((prev) => {
      const copy = [...prev.articles];
      if (copy[index]) {
        copy[index] = { ...copy[index], [field]: value };
      }
      return { ...prev, articles: copy };
    });
  };

  const handleMoveArticle = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= formData.articles.length) return;
    setFormData((prev) => {
      const copy = [...prev.articles];
      const item = copy[index];
      copy[index] = copy[target];
      copy[target] = item;
      return { ...prev, articles: copy };
    });
    if (activeArticleIndex === index) {
      setActiveArticleIndex(target);
    } else if (activeArticleIndex === target) {
      setActiveArticleIndex(index);
    }
  };

  const handleToggleWithdrawArticle = (index) => {
    setFormData((prev) => {
      const copy = [...prev.articles];
      if (copy[index]) {
        copy[index] = { ...copy[index], isWithdrawn: !copy[index].isWithdrawn };
      }
      return { ...prev, articles: copy };
    });
  };

  const handleRemoveArticle = (index) => {
    const art = formData.articles[index];
    if (!window.confirm(`¿Confirmas eliminar el artículo '${art?.title || 'este artículo'}'?`)) {
      return;
    }
    setFormData((prev) => {
      const copy = prev.articles.filter((_, i) => i !== index);
      return { ...prev, articles: copy };
    });
    if (activeArticleIndex === index) {
      setActiveArticleIndex(null);
    } else if (activeArticleIndex > index) {
      setActiveArticleIndex(activeArticleIndex - 1);
    }
  };

  const handleAddExternalUrl = (artIndex) => {
    setFormData((prev) => {
      const copy = [...prev.articles];
      if (copy[artIndex]) {
        const links = Array.isArray(copy[artIndex].externalLinks) ? [...copy[artIndex].externalLinks] : [];
        links.push({ text: 'Enlace institucional', url: 'https://' });
        copy[artIndex] = { ...copy[artIndex], externalLinks: links };
      }
      return { ...prev, articles: copy };
    });
  };

  const handleUpdateExternalUrl = (artIndex, linkIndex, field, value) => {
    setFormData((prev) => {
      const copy = [...prev.articles];
      if (copy[artIndex] && copy[artIndex].externalLinks && copy[artIndex].externalLinks[linkIndex]) {
        const links = [...copy[artIndex].externalLinks];
        links[linkIndex] = { ...links[linkIndex], [field]: value };
        copy[artIndex] = { ...copy[artIndex], externalLinks: links };
      }
      return { ...prev, articles: copy };
    });
  };

  const handleRemoveExternalUrl = (artIndex, linkIndex) => {
    setFormData((prev) => {
      const copy = [...prev.articles];
      if (copy[artIndex] && copy[artIndex].externalLinks) {
        const links = copy[artIndex].externalLinks.filter((_, i) => i !== linkIndex);
        copy[artIndex] = { ...copy[artIndex], externalLinks: links };
      }
      return { ...prev, articles: copy };
    });
  };

  const handleAddFaq = () => {
    setFormData((prev) => ({
      ...prev,
      faqs: [...prev.faqs, { question: '', answer: '', tags: [] }],
    }));
  };

  const handleUpdateFaq = (index, field, value) => {
    setFormData((prev) => {
      const copy = [...prev.faqs];
      if (copy[index]) {
        copy[index] = { ...copy[index], [field]: value };
      }
      return { ...prev, faqs: copy };
    });
  };

  const handleRemoveFaq = (index) => {
    setFormData((prev) => ({
      ...prev,
      faqs: prev.faqs.filter((_, i) => i !== index),
    }));
  };

  const handleStatusChange = async (proc, newStatus) => {
    try {
      const res = await api.updateAdminProcedureStatus(proc.procedureId, newStatus);
      if (!res || !res.success) {
        setFeedback({
          type: 'error',
          text: res?.message || `Error al cambiar estado editorial a ${newStatus}.`,
        });
        return;
      }
      const actionName = newStatus === 'published' ? 'publicado' : newStatus === 'archived' ? 'archivado' : 'pasado a borrador';
      setFeedback({ type: 'success', text: `Trámite '${proc.title}' ${actionName} correctamente.` });
      fetchProcedures();
    } catch (err) {
      console.error('[HelpContentManager] Error cambiando estado:', err);
      setFeedback({ type: 'error', text: err.message || 'Error al cambiar estado editorial.' });
    }
  };

  const handleOpenHistory = (proc) => {
    setHistoryTarget(proc);
    setIsHistoryOpen(true);
    announce(`Historial de versiones para ${proc.title}`, 'polite');
  };

  const handleRollback = async (proc, versionNum) => {
    if (!window.confirm(`¿Seguro que deseas revertir el trámite '${proc.title}' a la versión v${versionNum}?`)) {
      return;
    }
    setIsRollingBack(true);
    try {
      const res = await api.rollbackAdminProcedure(proc.procedureId, versionNum);
      if (!res || !res.success) {
        setFeedback({
          type: 'error',
          text: res?.message || `Error al restaurar a la versión v${versionNum}.`,
        });
        return;
      }
      setFeedback({ type: 'success', text: `Trámite restaurado exitosamente a la versión v${versionNum}.` });
      setIsHistoryOpen(false);
      fetchProcedures();
    } catch (err) {
      console.error('[HelpContentManager] Error en rollback:', err);
      setFeedback({ type: 'error', text: err.message || 'Error al revertir versión.' });
    } finally {
      setIsRollingBack(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in" {...getVoiceProps('Gestión de Trámites y Contenidos')}>
      {/* Feedback banner */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`p-4 rounded-xl border flex items-center justify-between text-xs sm:text-sm font-bold shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-rose-600" />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-neutral-500 hover:text-neutral-900 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label="Cerrar notificación"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Administración — Centro de Ayuda
          </span>
          <h2 className="text-2xl sm:text-[28px] font-extrabold text-[#001B2E] tracking-tight leading-tight">
            Gestión de trámites y contenidos
          </h2>
          <p className="text-sm text-slate-600 font-normal">
            Control del ciclo de vida editorial (Borrador, Publicado, Archivado), versionamiento y trazabilidad para el Centro de Ayuda institucional.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchProcedures}
            disabled={isLoading}
            className="min-h-[42px] gap-1.5 text-xs font-semibold bg-white border-slate-200"
            aria-label="Actualizar catálogo de trámites"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refrescar
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenCreate}
            className="min-h-[42px] gap-1.5 text-xs font-bold bg-[#001B2E] hover:bg-[#002B49] text-white"
          >
            <Plus className="w-4 h-4" />
            Nuevo Trámite
          </Button>
        </div>
      </div>

      {/* Filters + Procedures Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por título, ID o categoría..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
              aria-label="Filtrar trámites por texto"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span className="text-xs font-bold text-slate-600">Estado:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[42px] px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 cursor-pointer"
              aria-label="Filtrar por estado editorial"
            >
              <option value="all">Todos los estados</option>
              <option value="published">Publicados únicamente</option>
              <option value="draft">Borradores</option>
              <option value="archived">Archivados</option>
            </select>
          </div>
        </div>

      {/* Procedures Table */}
      <div className="overflow-hidden">
        {isLoading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-neutral-500">
            <Loader2 className="w-8 h-8 animate-spin text-brand-navy" />
            <p className="text-sm font-bold">Cargando catálogo editorial...</p>
          </div>
        ) : loadError ? (
          <div className="p-12 text-center text-rose-700 bg-rose-50/50">
            <AlertCircle className="w-12 h-12 mx-auto text-rose-500 mb-2" />
            <p className="text-sm font-bold text-rose-950 mb-1">Error al consultar el catálogo editorial</p>
            <p className="text-xs text-rose-800 max-w-md mx-auto mb-4">{loadError}</p>
            <Button variant="secondary" size="sm" onClick={fetchProcedures} className="mx-auto">
              <RefreshCw className="w-4 h-4 mr-2" />
              Reintentar
            </Button>
          </div>
        ) : filteredProcedures.length === 0 ? (
          <div className="p-12 text-center text-neutral-500">
            <BookOpen className="w-12 h-12 mx-auto text-neutral-300 mb-2" />
            <p className="text-sm font-bold">
              {searchTerm || statusFilter !== 'all'
                ? 'No se encontraron trámites con los filtros seleccionados.'
                : 'No hay trámites registrados en el catálogo editorial.'}
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              {searchTerm || statusFilter !== 'all'
                ? 'Intenta con otro término de búsqueda o cambia el filtro de estado.'
                : 'Puedes crear un nuevo trámite institucional usando el botón "Nuevo Trámite".'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-700 font-black">
                  <th scope="col" className="px-4 py-3">Trámite / Identificador</th>
                  <th scope="col" className="px-4 py-3">Categoría</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                  <th scope="col" className="px-4 py-3">Versión</th>
                  <th scope="col" className="px-4 py-3">Plazo</th>
                  <th scope="col" className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredProcedures.map((proc) => {
                  const statusInfo = STATUS_LABELS[proc.status] || STATUS_LABELS.draft;
                  return (
                    <tr key={proc.procedureId || proc._id} className="hover:bg-neutral-50/70 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-brand-navy flex items-center gap-2">
                          <span>{proc.title}</span>
                          {proc.isPaedisPriority && (
                            <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-900 border border-purple-200">
                              PAEDIS
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                          ID: {proc.procedureId}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-neutral-800">
                        {proc.categoryTitle || proc.category || 'Orientación General'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold border ${statusInfo.border}`}>
                          {statusInfo.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-black text-neutral-700">
                        v{proc.version || 1}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-neutral-600 font-medium">
                        {proc.estimatedDays !== undefined && proc.estimatedDays !== null ? (proc.estimatedDays > 0 ? `${proc.estimatedDays} días hábiles` : 'Inmediato') : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                        {/* Editar */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenEdit(proc)}
                          className="h-8 w-8 p-0 text-neutral-600 hover:text-brand-navy"
                          title="Editar trámite"
                          aria-label={`Editar ${proc.title}`}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>

                        {/* Historial / Rollback */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenHistory(proc)}
                          className="h-8 w-8 p-0 text-neutral-600 hover:text-purple-700"
                          title="Historial de versiones"
                          aria-label={`Historial de ${proc.title}`}
                        >
                          <History className="w-4 h-4" />
                        </Button>

                        {/* Cambiar a Publicado */}
                        {proc.status !== 'published' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleStatusChange(proc, 'published')}
                            className="h-8 px-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
                            title="Publicar trámite"
                          >
                            Publicar
                          </Button>
                        )}

                        {/* Archivar */}
                        {proc.status === 'published' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleStatusChange(proc, 'archived')}
                            className="h-8 px-2 text-xs font-bold text-neutral-600 hover:bg-neutral-100"
                            title="Archivar trámite"
                          >
                            Archivar
                          </Button>
                        )}

                        {/* Regresar a Borrador si está archivado */}
                        {proc.status === 'archived' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleStatusChange(proc, 'draft')}
                            className="h-8 px-2 text-xs font-bold text-amber-700 hover:bg-amber-50"
                            title="Desarchivar a borrador"
                          >
                            A Borrador
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </div>

      {/* Editor Modal */}
      {isEditorOpen && (
        <Modal
          isOpen={isEditorOpen}
          onClose={() => setIsEditorOpen(false)}
          title={editingProcedure ? `Editar Trámite: ${editingProcedure.title} (v${editingProcedure.version})` : 'Crear Nuevo Trámite Editorial'}
          maxWidth="max-w-4xl"
        >
          <form onSubmit={handleSaveProcedure} className="space-y-4">
            {/* Tab navigation */}
            <div className="flex items-center gap-1.5 border-b border-neutral-200 pb-2 overflow-x-auto text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveEditorTab('general')}
                className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeEditorTab === 'general'
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                1. General
              </button>

              <button
                type="button"
                onClick={() => setActiveEditorTab('articles')}
                className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeEditorTab === 'articles'
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                2. Artículos ({formData.articles.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveEditorTab('steps')}
                className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeEditorTab === 'steps'
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                <FileCheck className="w-3.5 h-3.5" />
                3. Requisitos y Pasos
              </button>

              <button
                type="button"
                onClick={() => setActiveEditorTab('metadata')}
                className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeEditorTab === 'metadata'
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                4. Metadatos y FAQs
              </button>
            </div>

            {/* TAB 1: GENERAL */}
            {activeEditorTab === 'general' && (
              <div className="space-y-4 animate-fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="procedureIdInput" className="block text-xs font-bold text-neutral-700">
                      <span className="block mb-1">Identificador Único (procedureId) *</span>
                      <input
                        id="procedureIdInput"
                        name="procedureId"
                        type="text"
                        value={formData.procedureId}
                        onChange={(e) => setFormData({ ...formData, procedureId: e.target.value })}
                        disabled={Boolean(editingProcedure)}
                        placeholder="ej. certificado-alumno-regular"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 disabled:bg-neutral-100 font-mono font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                        required
                      />
                    </label>
                  </div>

                  <div>
                    <label htmlFor="procedureCategorySelect" className="block text-xs font-bold text-neutral-700">
                      <span className="block mb-1">Categoría Institucional *</span>
                      <select
                        id="procedureCategorySelect"
                        name="category"
                        value={formData.categoryKey}
                        onChange={(e) => {
                          const selectedCat = CANONICAL_CATEGORIES.find((c) => c.key === e.target.value);
                          setFormData({
                            ...formData,
                            categoryKey: e.target.value,
                            categoryTitle: selectedCat ? selectedCat.label : e.target.value,
                          });
                        }}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white font-bold text-neutral-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      >
                        {CANONICAL_CATEGORIES.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                <div>
                  <label htmlFor="procedureTitleInput" className="block text-xs font-bold text-neutral-700">
                    <span className="block mb-1">Título del Trámite *</span>
                    <input
                      id="procedureTitleInput"
                      name="title"
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="ej. Solicitud de Certificado de Alumno Regular"
                      className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300 font-bold text-brand-navy focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      required
                    />
                  </label>
                </div>

                <div>
                  <label htmlFor="procedurePurposeInput" className="block text-xs font-bold text-neutral-700">
                    <span className="block mb-1">Propósito del Trámite (Finalidad institucional)</span>
                    <input
                      id="procedurePurposeInput"
                      name="purpose"
                      type="text"
                      value={formData.purpose}
                      onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                      placeholder="ej. Acreditar condición de estudiante regular para asignaciones familiares o beneficios externos"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    />
                  </label>
                </div>

                <div>
                  <label htmlFor="procedureDescriptionTextarea" className="block text-xs font-bold text-neutral-700">
                    <span className="block mb-1">Descripción Institucional</span>
                    <textarea
                      id="procedureDescriptionTextarea"
                      name="description"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      rows={3}
                      placeholder="Breve explicación de la finalidad del trámite y a quién va dirigido..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="procedureDestinationPortalInput" className="block text-xs font-bold text-neutral-700">
                      <span className="block mb-1">Portal de Destino</span>
                      <input
                        id="procedureDestinationPortalInput"
                        name="destinationPortal"
                        type="text"
                        value={formData.destinationPortal}
                        onChange={(e) => setFormData({ ...formData, destinationPortal: e.target.value })}
                        placeholder="ej. Portal Experiencia Vivo Duoc UC"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      />
                    </label>
                  </div>

                  <div>
                    <label htmlFor="procedureOfficialUrlInput" className="block text-xs font-bold text-neutral-700">
                      <span className="block mb-1">Enlace Oficial Externo (Portal Duoc UC)</span>
                      <input
                        id="procedureOfficialUrlInput"
                        name="officialUrl"
                        type="url"
                        value={formData.officialUrl}
                        onChange={(e) => setFormData({ ...formData, officialUrl: e.target.value })}
                        placeholder="https://experienciavivo.duoc.cl/tramites/..."
                        className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-mono font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="procedureEstimatedDaysInput" className="block text-xs font-bold text-neutral-700">
                      <span className="block mb-1">Plazo Estimado (días hábiles)</span>
                      <input
                        id="procedureEstimatedDaysInput"
                        name="estimatedDays"
                        type="number"
                        min="0"
                        max="60"
                        value={formData.estimatedDays ?? ''}
                        placeholder="Ej. 3 (opcional)"
                        onChange={(e) => setFormData({ ...formData, estimatedDays: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <label htmlFor="paedisCheckbox" className="flex items-center gap-2 text-xs font-bold text-neutral-800 cursor-pointer">
                      <input
                        type="checkbox"
                        id="paedisCheckbox"
                        name="paedisCheckbox"
                        checked={formData.isPaedisPriority}
                        onChange={(e) => setFormData({ ...formData, isPaedisPriority: e.target.checked })}
                        className="w-4 h-4 rounded text-brand-navy focus-visible:ring-amber-400 cursor-pointer"
                      />
                      <span>Marcar como prioridad o trámite con adaptaciones PAEDIS</span>
                    </label>
                  </div>
                </div>

                {formData.isPaedisPriority && (
                  <div>
                    <label htmlFor="procedurePaedisTipInput" className="block text-xs font-bold text-purple-900">
                      <span className="block mb-1">Indicaciones o Adaptaciones PAEDIS</span>
                      <textarea
                        id="procedurePaedisTipInput"
                        name="paedisTip"
                        value={formData.paedisTip}
                        onChange={(e) => setFormData({ ...formData, paedisTip: e.target.value })}
                        rows={2}
                        placeholder="Instrucciones específicas para estudiantes del programa de inclusión..."
                        className="w-full px-3 py-2 text-xs rounded-xl border border-purple-300 bg-purple-50/50 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ARTÍCULOS Y GUÍAS */}
            {activeEditorTab === 'articles' && (
              <div className="space-y-4 animate-fade-in">
                {activeArticleIndex === null ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-neutral-600">
                        Los artículos contienen las guías e instructivos paso a paso para el estudiante.
                      </p>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleAddArticle}
                        className="gap-1.5 text-xs font-bold bg-brand-navy text-white hover:bg-blue-900"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar Artículo
                      </Button>
                    </div>

                    {formData.articles.length === 0 ? (
                      <div className="p-8 text-center text-xs text-neutral-500 bg-neutral-50 rounded-xl border border-neutral-200">
                        <BookOpen className="w-8 h-8 mx-auto text-neutral-300 mb-2" />
                        <p className="font-bold">No hay artículos asociados a este trámite.</p>
                        <p className="text-neutral-400 mt-1">Haz clic en &quot;Agregar Artículo&quot; para crear una guía oficial.</p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                        {formData.articles.map((art, idx) => (
                          <div
                            key={art.id || idx}
                            className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                              art.isWithdrawn
                                ? 'bg-neutral-50/60 border-neutral-200 opacity-60'
                                : 'bg-white border-neutral-200 shadow-2xs hover:border-brand-navy/30'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-brand-navy">
                                  #{idx + 1}. {art.title}
                                </span>
                                {art.isWithdrawn && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-neutral-200 text-neutral-800">
                                    Retirado
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                                ID: {art.id} {art.externalLinks?.length ? `— ${art.externalLinks.length} enlace(s) externo(s)` : ''}
                              </div>
                              {art.summary && (
                                <p className="text-xs text-neutral-600 truncate mt-1">{art.summary}</p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={idx === 0}
                                onClick={() => handleMoveArticle(idx, -1)}
                                className="h-7 w-7 p-0 text-neutral-500 hover:text-brand-navy"
                                title="Mover artículo arriba"
                                aria-label={`Subir artículo ${art.title}`}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={idx === formData.articles.length - 1}
                                onClick={() => handleMoveArticle(idx, 1)}
                                className="h-7 w-7 p-0 text-neutral-500 hover:text-brand-navy"
                                title="Mover artículo abajo"
                                aria-label={`Bajar artículo ${art.title}`}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleToggleWithdrawArticle(idx)}
                                className={`h-7 px-2 text-xs font-bold ${
                                  art.isWithdrawn ? 'text-emerald-700 hover:bg-emerald-50' : 'text-amber-700 hover:bg-amber-50'
                                }`}
                                title={art.isWithdrawn ? 'Reactivar artículo' : 'Retirar artículo'}
                              >
                                {art.isWithdrawn ? 'Reactivar' : 'Retirar'}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setActiveArticleIndex(idx);
                                  setArticlePreviewMode(false);
                                }}
                                className="h-7 px-2 text-xs font-bold gap-1 text-brand-navy hover:bg-blue-50"
                              >
                                <Edit className="w-3.5 h-3.5" />
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveArticle(idx)}
                                className="h-7 w-7 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                title="Eliminar artículo"
                                aria-label={`Eliminar artículo ${art.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* SUB-EDITOR DE ARTÍCULO ESPECÍFICO */
                  <div className="space-y-4 p-4 border border-brand-navy/20 bg-blue-50/20 rounded-2xl animate-fade-in">
                    <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                      <button
                        type="button"
                        onClick={() => setActiveArticleIndex(null)}
                        className="text-xs font-bold text-brand-navy hover:underline flex items-center gap-1"
                      >
                        ← Volver a lista de artículos
                      </button>
                      <span className="text-[11px] font-mono text-neutral-500">
                        ID: <strong>{formData.articles[activeArticleIndex]?.id}</strong> (Preservado)
                      </span>
                    </div>

                    <div>
                      <label htmlFor="articleTitleInput" className="block text-xs font-bold text-neutral-700">
                        <span className="block mb-1">Título del Artículo *</span>
                        <input
                          id="articleTitleInput"
                          name="articleTitle"
                          type="text"
                          value={formData.articles[activeArticleIndex]?.title || ''}
                          onChange={(e) => handleUpdateArticle(activeArticleIndex, 'title', e.target.value)}
                          placeholder="ej. Pasos detallados para solicitar certificado"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-bold text-brand-navy focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                          required
                        />
                      </label>
                    </div>

                    <div>
                      <label htmlFor="articleSummaryInput" className="block text-xs font-bold text-neutral-700">
                        <span className="block mb-1">Resumen del Artículo (Opcional)</span>
                        <textarea
                          id="articleSummaryInput"
                          name="articleSummary"
                          value={formData.articles[activeArticleIndex]?.summary || ''}
                          onChange={(e) => handleUpdateArticle(activeArticleIndex, 'summary', e.target.value)}
                          rows={2}
                          placeholder="Breve introducción o resumen ejecutivo..."
                          className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                        />
                      </label>
                    </div>

                    {/* CUERPO HTML CON VISTA PREVIA */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-neutral-700">Cuerpo del Contenido (HTML / Texto)</span>
                        <div className="flex items-center gap-1 border border-neutral-200 rounded-lg p-0.5 bg-neutral-100">
                          <button
                            type="button"
                            onClick={() => setArticlePreviewMode(false)}
                            className={`px-2 py-0.5 text-[11px] font-bold rounded flex items-center gap-1 ${
                              !articlePreviewMode ? 'bg-white text-brand-navy shadow-2xs' : 'text-neutral-600'
                            }`}
                          >
                            <Code className="w-3 h-3" />
                            Editor HTML
                          </button>
                          <button
                            type="button"
                            onClick={() => setArticlePreviewMode(true)}
                            className={`px-2 py-0.5 text-[11px] font-bold rounded flex items-center gap-1 ${
                              articlePreviewMode ? 'bg-white text-brand-navy shadow-2xs' : 'text-neutral-600'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                            Vista Previa Segura
                          </button>
                        </div>
                      </div>

                      {!articlePreviewMode ? (
                        <label htmlFor="articleBodyTextarea" className="block">
                          <span className="sr-only">Cuerpo HTML del Artículo</span>
                          <textarea
                            id="articleBodyTextarea"
                            name="articleBody"
                            value={formData.articles[activeArticleIndex]?.body || ''}
                            onChange={(e) => handleUpdateArticle(activeArticleIndex, 'body', e.target.value)}
                            rows={8}
                            placeholder="<p>Texto del artículo en formato HTML...</p>"
                            className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-neutral-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                          />
                        </label>
                      ) : (
                        <div
                          className="p-4 border border-neutral-200 rounded-xl bg-white max-h-72 overflow-y-auto text-xs text-neutral-800 leading-relaxed shadow-inner"
                          dangerouslySetInnerHTML={{
                            __html: sanitizeArticleHtml(formData.articles[activeArticleIndex]?.body || '<p class="text-neutral-400 italic">Sin contenido.</p>'),
                          }}
                        />
                      )}
                    </div>

                    {/* ENLACES EXTERNOS DEL ARTÍCULO */}
                    <div className="pt-2 border-t border-neutral-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-neutral-700 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-brand-navy" />
                          Enlaces Externos del Artículo ({formData.articles[activeArticleIndex]?.externalLinks?.length || 0})
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleAddExternalUrl(activeArticleIndex)}
                          className="h-6 px-2 text-[11px] font-bold gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          Agregar Enlace
                        </Button>
                      </div>

                      <div className="space-y-2">
                        {(formData.articles[activeArticleIndex]?.externalLinks || []).map((link, linkIdx) => (
                          <div key={linkIdx} className="flex items-center gap-2">
                            <label htmlFor={`extLinkText-${linkIdx}`} className="flex-1">
                              <span className="sr-only">Texto del Enlace</span>
                              <input
                                id={`extLinkText-${linkIdx}`}
                                type="text"
                                value={link.text || ''}
                                onChange={(e) => handleUpdateExternalUrl(activeArticleIndex, linkIdx, 'text', e.target.value)}
                                placeholder="Texto visible del enlace"
                                className="w-full px-2.5 py-1 text-xs rounded-lg border border-neutral-300 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                              />
                            </label>
                            <label htmlFor={`extLinkUrl-${linkIdx}`} className="flex-1">
                              <span className="sr-only">URL del Enlace</span>
                              <input
                                id={`extLinkUrl-${linkIdx}`}
                                type="url"
                                value={link.url || ''}
                                onChange={(e) => handleUpdateExternalUrl(activeArticleIndex, linkIdx, 'url', e.target.value)}
                                placeholder="https://..."
                                className="w-full px-2.5 py-1 text-xs font-mono rounded-lg border border-neutral-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                              />
                            </label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveExternalUrl(activeArticleIndex, linkIdx)}
                              className="h-7 w-7 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                              title="Eliminar enlace"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveArticleIndex(null)}
                        className="text-xs font-bold"
                      >
                        Listo con este artículo
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: REQUISITOS Y PASOS */}
            {activeEditorTab === 'steps' && (
              <div className="space-y-4 animate-fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="procedureRequirementsTextarea" className="block text-xs font-bold text-neutral-700">
                      <span className="block mb-1">Requisitos Previos (uno por línea)</span>
                      <textarea
                        id="procedureRequirementsTextarea"
                        name="requirementsText"
                        value={formData.requirementsText}
                        onChange={(e) => setFormData({ ...formData, requirementsText: e.target.value })}
                        rows={5}
                        placeholder="Matrícula vigente en semestre activo&#10;Cédula de identidad al día"
                        className="w-full px-3 py-2 text-xs font-mono font-normal rounded-xl border border-neutral-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      />
                    </label>
                  </div>

                  <div>
                    <label htmlFor="procedureDocumentsTextarea" className="block text-xs font-bold text-neutral-700">
                      <span className="block mb-1">Documentos Requeridos (uno por línea)</span>
                      <textarea
                        id="procedureDocumentsTextarea"
                        name="documentsText"
                        value={formData.documentsText}
                        onChange={(e) => setFormData({ ...formData, documentsText: e.target.value })}
                        rows={5}
                        placeholder="Copia de Cédula de Identidad&#10;Certificado de Nacimiento"
                        className="w-full px-3 py-2 text-xs font-mono font-normal rounded-xl border border-neutral-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label htmlFor="procedureStepsTextarea" className="block text-xs font-bold text-neutral-700">
                    <span className="block mb-1">Pasos a Seguir (uno por línea)</span>
                    <textarea
                      id="procedureStepsTextarea"
                      name="stepsText"
                      value={formData.stepsText}
                      onChange={(e) => setFormData({ ...formData, stepsText: e.target.value })}
                      rows={5}
                      placeholder="1. Ingresar a Vivo Duoc&#10;2. Seleccionar Certificados&#10;3. Descargar PDF con firma digital"
                      className="w-full px-3 py-2 text-xs font-mono font-normal rounded-xl border border-neutral-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    />
                  </label>
                </div>

                <div>
                  <label htmlFor="procedureRawInstructionsTextarea" className="block text-xs font-bold text-neutral-700">
                    <span className="block mb-1">Instrucciones Planas Alternativas (Accesibilidad / Lectura Simple)</span>
                    <textarea
                      id="procedureRawInstructionsTextarea"
                      name="rawInstructions"
                      value={formData.rawInstructions}
                      onChange={(e) => setFormData({ ...formData, rawInstructions: e.target.value })}
                      rows={3}
                      placeholder="Resumen textual plano en lenguaje sencillo para lectores de pantalla..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* TAB 4: METADATOS Y FAQS */}
            {activeEditorTab === 'metadata' && (
              <div className="space-y-4 animate-fade-in">
                <div>
                  <label htmlFor="procedureIntentTagsInput" className="block text-xs font-bold text-neutral-700">
                    <span className="block mb-1">Etiquetas de Búsqueda Intencional (separadas por coma)</span>
                    <input
                      id="procedureIntentTagsInput"
                      name="intentTags"
                      type="text"
                      value={formData.intentTagsText}
                      onChange={(e) => setFormData({ ...formData, intentTagsText: e.target.value })}
                      placeholder="ej. certificado, matricula, arancel, pase escolar"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    />
                  </label>
                </div>

                <div>
                  <label htmlFor="procedureAliasesInput" className="block text-xs font-bold text-neutral-700">
                    <span className="block mb-1">Palabras Clave y Aliases (separadas por coma)</span>
                    <input
                      id="procedureAliasesInput"
                      name="aliases"
                      type="text"
                      value={formData.aliasesText}
                      onChange={(e) => setFormData({ ...formData, aliasesText: e.target.value })}
                      placeholder="ej. certificado notas, concentracion notas, record academico"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    />
                  </label>
                </div>

                {/* Preguntas Frecuentes (FAQs) */}
                <div className="pt-2 border-t border-neutral-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-neutral-700 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-brand-navy" />
                      Preguntas Frecuentes (FAQs) ({formData.faqs.length})
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddFaq}
                      className="h-6 px-2 text-[11px] font-bold gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      Agregar FAQ
                    </Button>
                  </div>

                  {formData.faqs.length === 0 ? (
                    <p className="text-xs text-neutral-400 italic">No hay preguntas frecuentes asociadas.</p>
                  ) : (
                    <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                      {formData.faqs.map((faq, fIdx) => (
                        <div key={fIdx} className="p-3 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-brand-navy">Pregunta #{fIdx + 1}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveFaq(fIdx)}
                              className="h-6 w-6 p-0 text-rose-500 hover:text-rose-700"
                              title="Eliminar pregunta"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                          <label htmlFor={`faqQuestion-${fIdx}`} className="block">
                            <span className="sr-only">Pregunta</span>
                            <input
                              id={`faqQuestion-${fIdx}`}
                              type="text"
                              value={faq.question || ''}
                              onChange={(e) => handleUpdateFaq(fIdx, 'question', e.target.value)}
                              placeholder="¿Cuál es la pregunta frecuente?"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                            />
                          </label>
                          <label htmlFor={`faqAnswer-${fIdx}`} className="block">
                            <span className="sr-only">Respuesta</span>
                            <textarea
                              id={`faqAnswer-${fIdx}`}
                              value={faq.answer || ''}
                              onChange={(e) => handleUpdateFaq(fIdx, 'answer', e.target.value)}
                              rows={2}
                              placeholder="Respuesta explicativa para el estudiante..."
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Motivo de Modificación Editorial (Trazabilidad E-005) */}
            {editingProcedure && (
              <div className="pt-2 border-t border-neutral-200">
                <label htmlFor="procedureChangeReasonInput" className="block text-xs font-bold text-purple-900">
                  <span className="block mb-1">Motivo de la Modificación Editorial (Trazabilidad E-005) *</span>
                  <input
                    id="procedureChangeReasonInput"
                    name="changeReason"
                    type="text"
                    value={formData.changeReason}
                    onChange={(e) => setFormData({ ...formData, changeReason: e.target.value })}
                    placeholder="ej. Actualización de requisitos y guías según Circular Académica 2026-1"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-purple-300 bg-purple-50/50 font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    required
                  />
                </label>
              </div>
            )}

            <div className="pt-4 border-t border-neutral-200 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditorOpen(false)}
                disabled={isSaving}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSaving}
                className="bg-brand-navy text-white hover:bg-blue-900"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Guardar Trámite'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* History Modal */}
      {isHistoryOpen && historyTarget && (
        <Modal
          isOpen={isHistoryOpen}
          onClose={() => setIsHistoryOpen(false)}
          title={`Historial de Versiones: ${historyTarget.title}`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4">
            <p className="text-xs text-neutral-600">
              Versión actual: <strong className="font-mono text-brand-navy">v{historyTarget.version || 1}</strong> ({STATUS_LABELS[historyTarget.status]?.label}).
              Puedes revertir a cualquier versión anterior preservando la trazabilidad.
            </p>

            {(!historyTarget.versionHistory || historyTarget.versionHistory.length === 0) ? (
              <div className="p-6 text-center text-xs text-neutral-500 bg-neutral-50 rounded-xl">
                No existen versiones previas archivadas para este trámite.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {historyTarget.versionHistory
                  .slice()
                  .reverse()
                  .map((item) => (
                    <div
                      key={item.version}
                      className="p-3 border border-neutral-200 rounded-xl bg-neutral-50 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-black text-brand-navy">
                          Versión v{item.version} — {item.title || item.snapshotData?.title || historyTarget.title}
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-0.5">
                          Fecha: {item.updatedAt ? new Date(item.updatedAt).toLocaleString('es-CL') : item.changedAt ? new Date(item.changedAt).toLocaleString('es-CL') : 'N/D'} por {item.updatedByEmail || item.changedBy || 'Editorial'}
                        </div>
                        {(item.changeSummary || item.reason) && (
                          <div className="text-[11px] text-purple-900 font-medium mt-1">
                            Motivo: {item.changeSummary || item.reason}
                          </div>
                        )}
                        {item.snapshotData?.articles?.length > 0 && (
                          <div className="text-[10px] text-brand-navy font-bold mt-0.5">
                            📄 Contiene {item.snapshotData.articles.length} artículo(s)
                          </div>
                        )}
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isRollingBack}
                        onClick={() => handleRollback(historyTarget, item.version)}
                        className="gap-1 text-xs font-bold hover:bg-purple-100 hover:text-purple-900 hover:border-purple-300"
                        title={`Restaurar a versión v${item.version}`}
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-purple-700" />
                        Restaurar v{item.version}
                      </Button>
                    </div>
                  ))}
              </div>
            )}

            <div className="pt-3 border-t border-neutral-200 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setIsHistoryOpen(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default HelpContentManager;
