import { Platform, Share } from 'react-native';

export type ReportPeriod = 'current_month' | 'all_time';

export interface ReportVehicle {
  id: string;
  name: string;
  brand?: string;
  model?: string;
  year?: number;
  plate?: string;
  currentOdometer?: number;
  fuelType?: string;
}

export interface ReportFuelRecord {
  id: string;
  vehicleId: string;
  date: number | Date;
  odometer?: number;
  liters: number;
  pricePerLiter?: number;
  totalCost: number;
  fuelType?: string;
  stationName?: string;
  deletedAt?: number | Date | null;
}

export interface ReportMaintenanceRecord {
  id: string;
  vehicleId: string;
  date: number | Date;
  odometer?: number;
  serviceType: string;
  description?: string;
  cost: number;
  workshopName?: string;
  deletedAt?: number | Date | null;
}

export interface ReportDailyEarning {
  id: string;
  vehicleId: string;
  platform: string;
  amount: number;
  kmDriven?: number;
  date: number | Date;
  notes?: string;
  deletedAt?: number | Date | null;
}

export interface AdvancedReportInput {
  period: ReportPeriod;
  selectedVehicle: ReportVehicle | null;
  vehicles?: ReportVehicle[];
  fuels: ReportFuelRecord[];
  maintenances: ReportMaintenanceRecord[];
  earnings: ReportDailyEarning[];
}

interface MonthlyRow {
  monthKey: string;
  label: string;
  earnings: number;
  fuelCost: number;
  maintenanceCost: number;
  netResult: number;
  km: number;
}

interface AdvancedReportResult {
  totalEarnings: number;
  earningsByPlatform: Record<string, number>;
  totalFuelCost: number;
  totalLiters: number;
  totalMaintenanceCost: number;
  totalExpenses: number;
  netOperationalResult: number;
  totalKm: number;
  realCostPerKm: number;
  netProfitPerKm: number;
  minRecommendedFarePerKm: number;
  monthlyRows: MonthlyRow[];
}

function normalizeDate(value: number | Date | undefined | null): Date | null {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value;
  const num = Number(value);
  if (isNaN(num)) return null;
  if (num < 1e12) return new Date(num * 1000);
  return new Date(num);
}

function isDeleted(record: { deletedAt?: number | Date | null }): boolean {
  if (!record.deletedAt) return false;
  const d = normalizeDate(record.deletedAt);
  return d !== null && !isNaN(d.getTime());
}

function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  return date.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });
}

function formatBrNumber(value: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatBrCurrency(value: number): string {
  return `R$ ${formatBrNumber(value)}`;
}

export function buildAdvancedReport(input: AdvancedReportInput): AdvancedReportResult {
  const { period, selectedVehicle, fuels, maintenances, earnings } = input;
  const vehicleId = selectedVehicle?.id ?? null;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const filterByVehicle = <T extends { vehicleId: string }>(records: T[]): T[] => {
    if (!vehicleId) return records;
    return records.filter((r) => r.vehicleId === vehicleId);
  };

  const filterByPeriod = <T extends { date: number | Date }>(records: T[]): T[] => {
    if (period === 'all_time') return records;
    return records.filter((r) => {
      const d = normalizeDate(r.date);
      if (!d || isNaN(d.getTime())) return false;
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    });
  };

  const filterDeleted = <T extends { deletedAt?: number | Date | null }>(records: T[]): T[] => {
    return records.filter((r) => !isDeleted(r));
  };

  const filteredFuels = filterByPeriod(filterByVehicle(filterDeleted(fuels)));
  const filteredMaintenances = filterByPeriod(filterByVehicle(filterDeleted(maintenances)));
  const filteredEarnings = filterByPeriod(filterByVehicle(filterDeleted(earnings)));

  const totalEarnings = filteredEarnings.reduce((sum, r) => sum + (r.amount || 0), 0);
  const earningsByPlatform: Record<string, number> = {};
  filteredEarnings.forEach((r) => {
    const platform = r.platform || 'Desconhecido';
    earningsByPlatform[platform] = (earningsByPlatform[platform] || 0) + (r.amount || 0);
  });

  const totalFuelCost = filteredFuels.reduce((sum, r) => sum + (r.totalCost || 0), 0);
  const totalLiters = filteredFuels.reduce((sum, r) => sum + (r.liters || 0), 0);
  const totalMaintenanceCost = filteredMaintenances.reduce((sum, r) => sum + (r.cost || 0), 0);
  const totalExpenses = totalFuelCost + totalMaintenanceCost;
  const netOperationalResult = totalEarnings - totalExpenses;

  let totalKm = filteredEarnings.reduce((sum, r) => sum + (r.kmDriven || 0), 0);
  if (totalKm === 0) {
    const allOdometers: number[] = [];
    filteredFuels.forEach((r) => {
      if (typeof r.odometer === 'number' && r.odometer > 0) allOdometers.push(r.odometer);
    });
    filteredMaintenances.forEach((r) => {
      if (typeof r.odometer === 'number' && r.odometer > 0) allOdometers.push(r.odometer);
    });
    if (allOdometers.length >= 2) {
      const minOdo = Math.min(...allOdometers);
      const maxOdo = Math.max(...allOdometers);
      totalKm = maxOdo - minOdo;
    }
  }

  const realCostPerKm = totalKm > 0 ? totalExpenses / totalKm : 0;
  const netProfitPerKm = totalKm > 0 ? netOperationalResult / totalKm : 0;
  const minRecommendedFarePerKm = realCostPerKm * 1.35;

  const monthlyMap = new Map<string, MonthlyRow>();
  const allRecords = [...filteredEarnings, ...filteredFuels, ...filteredMaintenances];
  allRecords.forEach((r) => {
    const d = normalizeDate(r.date);
    if (!d || isNaN(d.getTime())) return;
    const key = getMonthKey(d);
    if (!monthlyMap.has(key)) {
      monthlyMap.set(key, {
        monthKey: key,
        label: getMonthLabel(key),
        earnings: 0,
        fuelCost: 0,
        maintenanceCost: 0,
        netResult: 0,
        km: 0,
      });
    }
    const row = monthlyMap.get(key)!;
    if ('amount' in r) {
      row.earnings += r.amount || 0;
      row.km += r.kmDriven || 0;
    } else if ('totalCost' in r) {
      row.fuelCost += r.totalCost || 0;
    } else if ('cost' in r) {
      row.maintenanceCost += r.cost || 0;
    }
    row.netResult = row.earnings - row.fuelCost - row.maintenanceCost;
  });

  const monthlyRows = Array.from(monthlyMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));

  return {
    totalEarnings,
    earningsByPlatform,
    totalFuelCost,
    totalLiters,
    totalMaintenanceCost,
    totalExpenses,
    netOperationalResult,
    totalKm,
    realCostPerKm,
    netProfitPerKm,
    minRecommendedFarePerKm,
    monthlyRows,
  };
}

function generateReportHtml(report: AdvancedReportResult, input: AdvancedReportInput): string {
  const { selectedVehicle, period } = input;
  const periodLabel = period === 'current_month' ? 'M\u00EAs Atual' : 'Todo o Per\u00EDodo';
  const generationDate = new Date().toLocaleString('pt-BR');
  const vehicleInfo = selectedVehicle
    ? `${selectedVehicle.name} ${selectedVehicle.plate ? `(${selectedVehicle.plate})` : ''}`
    : 'Todos os Ve\u00EDculos';

  const rowsHtml = report.monthlyRows
    .map(
      (row) => `
    <tr>
      <td>${row.label}</td>
      <td class="currency">${formatBrCurrency(row.earnings)}</td>
      <td class="currency">${formatBrCurrency(row.fuelCost)}</td>
      <td class="currency">${formatBrCurrency(row.maintenanceCost)}</td>
      <td class="currency ${row.netResult >= 0 ? 'positive' : 'negative'}">${formatBrCurrency(row.netResult)}</td>
      <td class="number">${formatBrNumber(row.km)}</td>
    </tr>
  `
    )
    .join('');

  const platformRowsHtml = Object.entries(report.earningsByPlatform)
    .map(
      ([platform, amount]) => `
    <tr>
      <td>${platform}</td>
      <td class="currency">${formatBrCurrency(amount)}</td>
      <td class="number">${((amount / report.totalEarnings) * 100).toFixed(1)}%</td>
    </tr>
  `
    )
    .join('');

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Relat\u00F3rio Avan\u00E7ado ManutCar V3</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 12px; line-height: 1.4; color: #1a1a1a; padding: 20mm; }
    @media print { body { padding: 0; } }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; border-bottom: 2px solid #2563eb; padding-bottom: 16px; }
    .brand { font-size: 24px; font-weight: 700; color: #2563eb; }
    .subtitle { font-size: 14px; color: #6b7280; margin-top: 4px; }
    .meta { text-align: right; font-size: 12px; color: #374151; }
    .meta div { margin: 2px 0; }
    .cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 24px; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
    .card-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; margin-bottom: 8px; }
    .card-value { font-size: 20px; font-weight: 700; color: #1e293b; }
    .card-value.positive { color: #059669; }
    .card-value.negative { color: #dc2626; }
    .section { margin-bottom: 24px; }
    .section-title { font-size: 14px; font-weight: 600; color: #1e293b; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { padding: 8px 10px; text-align: left; border-bottom: 1px solid #e2e8f0; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; text-transform: uppercase; font-size: 10px; letter-spacing: 0.5px; }
    td.currency { text-align: right; font-variant-numeric: tabular-nums; }
    td.number { text-align: right; font-variant-numeric: tabular-nums; }
    tr:last-child td { border-bottom: none; }
    .positive { color: #059669; }
    .negative { color: #dc2626; }
    .footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #6b7280; text-align: center; line-height: 1.6; }
    @media print {
      .no-print { display: none; }
      body { font-size: 11px; }
      .cards { grid-template-columns: repeat(5, 1fr); }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">ManutCar V3</div>
      <div class="subtitle">Relat\u00F3rio Financeiro Avan\u00E7ado e TCO</div>
    </div>
    <div class="meta">
      <div><strong>Ve\u00EDculo:</strong> ${vehicleInfo}</div>
      <div><strong>Per\u00EDodo:</strong> ${periodLabel}</div>
      <div><strong>Gerado em:</strong> ${generationDate}</div>
    </div>
  </div>

  <div class="cards">
    <div class="card">
      <div class="card-title">Receita Bruta</div>
      <div class="card-value positive">${formatBrCurrency(report.totalEarnings)}</div>
    </div>
    <div class="card">
      <div class="card-title">Gastos Totais</div>
      <div class="card-value negative">${formatBrCurrency(report.totalExpenses)}</div>
    </div>
    <div class="card">
      <div class="card-title">Resultado L\u00EDquido</div>
      <div class="card-value ${report.netOperationalResult >= 0 ? 'positive' : 'negative'}">${formatBrCurrency(report.netOperationalResult)}</div>
    </div>
    <div class="card">
      <div class="card-title">Custo Real / km</div>
      <div class="card-value">${formatBrCurrency(report.realCostPerKm)}</div>
    </div>
    <div class="card">
      <div class="card-title">Tarifa M\u00EDnima Rec. / km</div>
      <div class="card-value">${formatBrCurrency(report.minRecommendedFarePerKm)}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Detalhamento por Plataforma</div>
    <table>
      <thead>
        <tr>
          <th>Plataforma</th>
          <th>Receita</th>
          <th>Participa\u00E7\u00E3o</th>
        </tr>
      </thead>
      <tbody>
        ${platformRowsHtml}
        <tr>
          <td><strong>Total</strong></td>
          <td class="currency"><strong>${formatBrCurrency(report.totalEarnings)}</strong></td>
          <td class="number"><strong>100.0%</strong></td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Evolu\u00E7\u00E3o Mensal</div>
    <table>
      <thead>
        <tr>
          <th>M\u00EAs</th>
          <th>Receita</th>
          <th>Combust\u00EDvel</th>
          <th>Manuten\u00E7\u00E3o</th>
          <th>Saldo L\u00EDquido</th>
          <th>Km</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  </div>

  <div class="footer">
    Relat\u00F3rio auxiliar gerado pelo ManutCar V3 para confer\u00EAncia financeira e apoio ao contador/IR. N\u00E3o substitui apura\u00E7\u00E3o fiscal oficial.
  </div>
</body>
</html>
  `.trim();
}

export async function exportAdvancedReportPdf(input: AdvancedReportInput): Promise<void> {
  const report = buildAdvancedReport(input);
  const html = generateReportHtml(report, input);

  if (Platform.OS === 'web') {
    const printWindow = window.open('', '_blank', 'width=800,height=600');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
      }, 250);
    } else {
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'manutcar_relatorio_avancado.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  } else {
    const lines: string[] = [];
    lines.push('MANUTCAR V3 - RELATORIO AVANCADO');
    lines.push('=====================================');
    lines.push('');
    const vehicleInfo = input.selectedVehicle
      ? `${input.selectedVehicle.name} ${input.selectedVehicle.plate ? `(${input.selectedVehicle.plate})` : ''}`
      : 'Todos os Veiculos';
    const periodLabel = input.period === 'current_month' ? 'Mes Atual' : 'Todo o Periodo';
    lines.push(`Veiculo: ${vehicleInfo}`);
    lines.push(`Periodo: ${periodLabel}`);
    lines.push(`Gerado em: ${new Date().toLocaleString('pt-BR')}`);
    lines.push('');
    lines.push('RESUMO FINANCEIRO');
    lines.push('-----------------');
    lines.push(`Receita Bruta: ${formatBrCurrency(report.totalEarnings)}`);
    lines.push(`Gastos com Combustivel: ${formatBrCurrency(report.totalFuelCost)}`);
    lines.push(`Gastos com Manutencao: ${formatBrCurrency(report.totalMaintenanceCost)}`);
    lines.push(`Gastos Totais: ${formatBrCurrency(report.totalExpenses)}`);
    lines.push(`Resultado Liquido Operacional: ${formatBrCurrency(report.netOperationalResult)}`);
    lines.push('');
    lines.push('TCO E METRICAS');
    lines.push('--------------');
    lines.push(`Km Totais: ${formatBrNumber(report.totalKm)}`);
    lines.push(`Custo Real / km: ${formatBrCurrency(report.realCostPerKm)}`);
    lines.push(`Lucro Liquido / km: ${formatBrCurrency(report.netProfitPerKm)}`);
    lines.push(`Tarifa Minima Recomendada / km: ${formatBrCurrency(report.minRecommendedFarePerKm)}`);
    lines.push('');
    lines.push('RECEITA POR PLATAFORMA');
    lines.push('----------------------');
    Object.entries(report.earningsByPlatform).forEach(([platform, amount]) => {
      const pct = report.totalEarnings > 0 ? ((amount / report.totalEarnings) * 100).toFixed(1) : '0.0';
      lines.push(`${platform}: ${formatBrCurrency(amount)} (${pct}%)`);
    });
    lines.push('');
    lines.push('EVOLUCAO MENSAL');
    lines.push('---------------');
    lines.push('Mes | Receita | Combustivel | Manutencao | Saldo | Km');
    report.monthlyRows.forEach((row) => {
      lines.push(
        `${row.label} | ${formatBrCurrency(row.earnings)} | ${formatBrCurrency(row.fuelCost)} | ${formatBrCurrency(row.maintenanceCost)} | ${formatBrCurrency(row.netResult)} | ${formatBrNumber(row.km)}`
      );
    });
    lines.push('');
    lines.push('Relatorio auxiliar gerado pelo ManutCar V3 para conferencia financeira e apoio ao contador/IR. Nao substitui apuracao fiscal oficial.');

    await Share.share({
      title: 'Relatorio Avancado ManutCar V3',
      message: lines.join('\n'),
    });
  }
}

export async function exportAdvancedReportCsv(input: AdvancedReportInput): Promise<void> {
  const report = buildAdvancedReport(input);
  const bom = '\uFEFF';
  const lines: string[] = [];

  lines.push('MANUTCAR V3 - RELATORIO AVANCADO');
  lines.push('');
  const vehicleInfo = input.selectedVehicle
    ? `${input.selectedVehicle.name} ${input.selectedVehicle.plate ? `(${input.selectedVehicle.plate})` : ''}`
    : 'Todos os Veiculos';
  const periodLabel = input.period === 'current_month' ? 'Mes Atual' : 'Todo o Periodo';
  lines.push(`Veiculo;${vehicleInfo}`);
  lines.push(`Periodo;${periodLabel}`);
  lines.push(`Gerado em;${new Date().toLocaleString('pt-BR')}`);
  lines.push('');

  lines.push('RESUMO FINANCEIRO & TCO');
  lines.push('Metrica;Valor');
  lines.push(`Receita Bruta;${formatBrCurrency(report.totalEarnings)}`);
  lines.push(`Gastos com Combustivel;${formatBrCurrency(report.totalFuelCost)}`);
  lines.push(`Total Litros;${formatBrNumber(report.totalLiters)}`);
  lines.push(`Gastos com Manutencao;${formatBrCurrency(report.totalMaintenanceCost)}`);
  lines.push(`Gastos Totais;${formatBrCurrency(report.totalExpenses)}`);
  lines.push(`Resultado Liquido Operacional;${formatBrCurrency(report.netOperationalResult)}`);
  lines.push(`Km Totais;${formatBrNumber(report.totalKm)}`);
  lines.push(`Custo Real / km;${formatBrCurrency(report.realCostPerKm)}`);
  lines.push(`Lucro Liquido / km;${formatBrCurrency(report.netProfitPerKm)}`);
  lines.push(`Tarifa Minima Recomendada / km;${formatBrCurrency(report.minRecommendedFarePerKm)}`);
  lines.push('');

  lines.push('RECEITA POR PLATAFORMA');
  lines.push('Plataforma;Receita;Participacao %');
  Object.entries(report.earningsByPlatform).forEach(([platform, amount]) => {
    const pct = report.totalEarnings > 0 ? ((amount / report.totalEarnings) * 100).toFixed(1) : '0.0';
    lines.push(`${platform};${formatBrCurrency(amount)};${pct}%`);
  });
  lines.push(`Total;${formatBrCurrency(report.totalEarnings)};100.0%`);
  lines.push('');

  lines.push('EVOLUCAO MENSAL');
  lines.push('Mes;Receita;Combustivel;Manutencao;Saldo Liquido;Km');
  report.monthlyRows.forEach((row) => {
    lines.push(
      `${row.label};${formatBrCurrency(row.earnings)};${formatBrCurrency(row.fuelCost)};${formatBrCurrency(row.maintenanceCost)};${formatBrCurrency(row.netResult)};${formatBrNumber(row.km)}`
    );
  });
  lines.push('');
  lines.push('Relatorio auxiliar gerado pelo ManutCar V3 para conferencia financeira e apoio ao contador/IR. Nao substitui apuracao fiscal oficial.');

  const csvContent = bom + lines.join('\n');

  if (Platform.OS === 'web') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'manutcar_relatorio_avancado.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } else {
    await Share.share({
      title: 'Relatorio Avancado ManutCar V3 (CSV)',
      message: csvContent,
    });
  }
}
