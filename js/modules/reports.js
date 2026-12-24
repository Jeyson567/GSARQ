import { listProjects } from '../services/project-service.js';
import { todayISO } from '../utils/dates.js';
import { escapeHtml } from '../utils/formatters.js';
import { emptyState, loadingState, setHtml } from '../utils/dom.js';
import { notify } from '../utils/notifications.js';
import {
  generateProjectGeneralReport,
  generatePeriodExpenseReport,
  generateCategoryReport,
  generateFinancialStatement,
  generateCompanyReport
} from '../pdf/pdf-generator.js';

export async function renderReports(view) {
  setHtml(view, loadingState('Preparando reportes...'));
  try {
    const projects = await listProjects();
    setHtml(view, `
      <section class="panel" style="margin-bottom:16px">
        <div class="form-grid">
          <div class="form-group">
            <label>Proyecto</label>
            <select id="report-project">
              <option value="">Seleccione un proyecto</option>
              ${projects.map((project) => `<option value="${project.id}">${escapeHtml(project.codigo)} · ${escapeHtml(project.nombre)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Desde</label><input type="date" id="report-from" value="${todayISO().slice(0, 8)}01"></div>
          <div class="form-group"><label>Hasta</label><input type="date" id="report-to" value="${todayISO()}"></div>
        </div>
      </section>
      <section class="report-grid">
        <article class="report-card"><h3>Reporte general del proyecto</h3><p>Ficha, indicadores financieros y movimientos vigentes.</p><button class="btn btn-primary" data-report="general">Descargar PDF</button></article>
        <article class="report-card"><h3>Gastos por período</h3><p>Movimientos vigentes comprendidos entre las fechas seleccionadas.</p><button class="btn btn-primary" data-report="periodo">Descargar PDF</button></article>
        <article class="report-card"><h3>Reporte por categorías</h3><p>Totales y participación de cada categoría de gasto.</p><button class="btn btn-primary" data-report="categorias">Descargar PDF</button></article>
        <article class="report-card"><h3>Estado financiero</h3><p>Presupuesto, saldo, ejecución e historial de modificaciones.</p><button class="btn btn-primary" data-report="financiero">Descargar PDF</button></article>
        <article class="report-card"><h3>Reporte general de la empresa</h3><p>Consolidado de todos los proyectos e inversión verificada.</p><button class="btn btn-dark" data-report="empresa">Descargar PDF</button></article>
      </section>
    `);

    view.querySelectorAll('[data-report]').forEach((button) => {
      button.addEventListener('click', async () => {
        const type = button.dataset.report;
        const projectId = document.getElementById('report-project').value;
        if (type !== 'empresa' && !projectId) {
          notify('Seleccione un proyecto.', 'warning');
          return;
        }
        button.disabled = true;
        try {
          if (type === 'general') await generateProjectGeneralReport(projectId);
          if (type === 'periodo') await generatePeriodExpenseReport(projectId, document.getElementById('report-from').value, document.getElementById('report-to').value);
          if (type === 'categorias') await generateCategoryReport(projectId);
          if (type === 'financiero') await generateFinancialStatement(projectId);
          if (type === 'empresa') await generateCompanyReport();
          notify('PDF generado.', 'success');
        } catch (error) {
          notify(error.message, 'error');
        } finally {
          button.disabled = false;
        }
      });
    });
  } catch (error) {
    setHtml(view, emptyState({ icon: 'file-text', title: 'No fue posible preparar los reportes', text: error.message }));
  }
}
