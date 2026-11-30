import * as fs from 'fs';
import * as path from 'path';
import { JSDOM } from 'jsdom';

// ============================================
// CONFIGURAÇÃO - AJUSTE CONFORME SEU HTML
// ============================================
const HTML_FILE_PATH = './diario-desenvolvimento.html'; // Caminho do seu arquivo HTML
const OUTPUT_FILE = './resumo_gemini.md';

// Seletores CSS para encontrar fases no seu HTML
// MODIFIQUE ESTES SELETORES conforme a estrutura real do seu arquivo
const SELECTORS = {
  // Container de cada fase (ex: <div class="phase">, <section>, <article>)
  phaseContainer: '.phase, .fase, section, article, .entry, .dev-phase',
  
  // Título da fase (ex: <h2>, <h3>, .title, [data-phase-title])
  phaseTitle: 'h1, h2, h3, .phase-title, .title, [data-phase]',
  
  // Status da fase (ex: .status, .badge, [data-status], :contains("Concluído"))
  phaseStatus: '.status, .badge, .phase-status, [data-status], .label',
  
  // Descrição/detalhes da fase
  phaseDescription: '.description, .content, .details, p, .body',
  
  // Data da fase (opcional)
  phaseDate: '.date, .timestamp, time, [data-date]',
};

// Palavras-chave para detectar status automaticamente se não houver elemento específico
const STATUS_KEYWORDS = {
  concluido: ['concluído', 'concluida', 'finalizado', 'done', 'completed', '✅', '✔️', 'finalizada'],
  emAndamento: ['em andamento', 'em progresso', 'andamento', 'progresso', 'wip', 'doing', '🔄', '⏳'],
  planejado: ['planejado', 'planejada', 'planejamento', 'planned', 'todo', 'backlog', '📋', '⏸️'],
  bloqueado: ['bloqueado', 'bloqueada', 'blocked', 'parado', '🚫', '⛔'],
};

// ============================================
// TIPOS
// ============================================

type PhaseStatus = 'Concluído' | 'Em andamento' | 'Planejado' | 'Bloqueado' | 'Desconhecido';

interface Phase {
  title: string;
  status: PhaseStatus;
  description: string;
  date?: string;
  rawStatusText: string;
}

// ============================================
// LÓGICA DE EXTRAÇÃO
// ============================================

function detectStatus(text: string): PhaseStatus {
  const lower = text.toLowerCase();
  
  for (const [status, keywords] of Object.entries(STATUS_KEYWORDS)) {
    if (keywords.some(k => lower.includes(k))) {
      const formatted = status.charAt(0).toUpperCase() + status.slice(1).replace('Andamento', ' andamento');
      return formatted as PhaseStatus;
    }
  }
  return 'Desconhecido';
}

function extractPhases(html: string): Phase[] {
  const dom = new JSDOM(html);
  const document = dom.window.document;
  const phases: Phase[] = [];

  const containers = document.querySelectorAll(SELECTORS.phaseContainer);
  
  if (containers.length === 0) {
    console.warn('⚠️ Nenhum container de fase encontrado com o seletor:', SELECTORS.phaseContainer);
    console.log('Tentando fallback: buscar por headings (h1-h3)...');
    
    // Fallback: agrupar por headings
    const headings = document.querySelectorAll('h1, h2, h3');
    let currentPhase: Phase | null = null;
    
    // Iterar sobre todos os elementos do body em ordem
    const allElements = Array.from(document.body.querySelectorAll('*'));
    
    for (const node of allElements) {
      if (['H1', 'H2', 'H3'].includes(node.tagName)) {
        if (currentPhase) phases.push(currentPhase);
        currentPhase = {
          title: node.textContent?.trim() || 'Sem título',
          status: 'Desconhecido',
          description: '',
          rawStatusText: '',
        };
      } else if (currentPhase && node.textContent?.trim()) {
        currentPhase.description += node.textContent.trim() + '\n';
        // Tentar detectar status no texto
        if (currentPhase.status === 'Desconhecido') {
          currentPhase.status = detectStatus(node.textContent);
          currentPhase.rawStatusText = node.textContent.trim().slice(0, 100);
        }
      }
    }
    if (currentPhase) phases.push(currentPhase);
    
    return phases;
  }

  for (const container of Array.from(containers)) {
    const titleEl = container.querySelector(SELECTORS.phaseTitle);
    const statusEl = container.querySelector(SELECTORS.phaseStatus);
    const descEl = container.querySelector(SELECTORS.phaseDescription);
    const dateEl = container.querySelector(SELECTORS.phaseDate);

    const title = titleEl?.textContent?.trim() || 'Fase sem título';
    const rawStatusText = statusEl?.textContent?.trim() || descEl?.textContent?.trim() || '';
    const status = statusEl ? detectStatus(statusEl.textContent || '') : detectStatus(rawStatusText);
    const description = descEl?.textContent?.trim() || container.textContent?.trim().replace(title, '').trim() || '';
    const date = dateEl?.textContent?.trim() || dateEl?.getAttribute('datetime') || undefined;

    phases.push({ title, status, description, date, rawStatusText });
  }

  return phases;
}

function generateMarkdown(phases: Phase[]): string {
  const now = new Date().toLocaleString('pt-BR');
  const statusCounts = phases.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  let md = `# Resumo das Fases de Desenvolvimento - ManutCar\n\n`;
  md += `> Gerado em: ${now}\n`;
  md += `> Total de fases: ${phases.length}\n\n`;

  // Resumo por status
  md += `## 📊 Resumo por Status\n\n`;
  for (const [status, count] of Object.entries(statusCounts)) {
    const icon = status === 'Concluído' ? '✅' : 
                 status === 'Em andamento' ? '🔄' : 
                 status === 'Planejado' ? '📋' : 
                 status === 'Bloqueado' ? '🚫' : '❓';
    md += `- ${icon} **${status}**: ${count}\n`;
  }
  md += `\n---\n\n`;

  // Detalhamento por status
  const statusOrder: PhaseStatus[] = ['Concluído', 'Em andamento', 'Planejado', 'Bloqueado', 'Desconhecido'];
  
  for (const status of statusOrder) {
    const statusPhases = phases.filter(p => p.status === status);
    if (statusPhases.length === 0) continue;

    const icon = status === 'Concluído' ? '✅' : 
                 status === 'Em andamento' ? '🔄' : 
                 status === 'Planejado' ? '📋' : 
                 status === 'Bloqueado' ? '🚫' : '❓';
    
    md += `## ${icon} ${status} (${statusPhases.length})\n\n`;
    
    for (const phase of statusPhases) {
      md += `### ${phase.title}\n\n`;
      if (phase.date) md += `**Data:** ${phase.date}\n\n`;
      if (phase.rawStatusText && phase.rawStatusText !== phase.description) {
        md += `**Status original:** ${phase.rawStatusText}\n\n`;
      }
      if (phase.description) {
        md += `${phase.description}\n\n`;
      }
      md += `---\n\n`;
    }
  }

  return md;
}

// ============================================
// EXECUÇÃO PRINCIPAL
// ============================================

async function main() {
  console.log('🔍 Iniciando extração de fases do diário de desenvolvimento...\n');

  // 1. Ler arquivo HTML
  if (!fs.existsSync(HTML_FILE_PATH)) {
    console.error(`❌ Arquivo não encontrado: ${HTML_FILE_PATH}`);
    console.log('\n📝 Edite a constante HTML_FILE_PATH no topo deste script com o caminho correto.');
    process.exit(1);
  }

  const html = fs.readFileSync(HTML_FILE_PATH, 'utf-8');
  console.log(`📄 HTML lido: ${(html.length / 1024).toFixed(1)} KB`);

  // 2. Extrair fases
  const phases = extractPhases(html);
  console.log(`🎯 Fases encontradas: ${phases.length}`);

  if (phases.length === 0) {
    console.log('\n⚠️ Nenhuma fase extraída. Verifique os seletores CSS em SELECTORS.');
    console.log('Dica: abra o HTML no navegador, inspecione uma fase e ajuste os seletores.');
  }

  // 3. Gerar markdown
  const markdown = generateMarkdown(phases);

  // 4. Salvar arquivo
  fs.writeFileSync(OUTPUT_FILE, markdown, 'utf-8');
  console.log(`\n✅ Resumo salvo em: ${path.resolve(OUTPUT_FILE)}`);
  console.log(`📝 Tamanho: ${(markdown.length / 1024).toFixed(1)} KB`);

  // 5. Mostrar preview no console
  console.log('\n' + '='.repeat(60));
  console.log('PREVIEW DO RESUMO:');
  console.log('='.repeat(60));
  console.log(markdown.slice(0, 2000) + (markdown.length > 2000 ? '\n... (truncado)' : ''));
}

main().catch(console.error);
