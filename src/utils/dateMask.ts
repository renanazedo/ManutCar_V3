export function formatDateDigitsInput(rawText: string): string {
  // Remove tudo que não for dígito
  const digits = rawText.replace(/\D/g, '').slice(0, 8);
  
  // Aplica máscara DD/MM/AAAA conforme digita
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function parseBrDateToTimestamp(dateInput: string): number {
  if (!dateInput || !dateInput.trim()) return 0;
  
  // Remove barras e espaços
  const digits = dateInput.replace(/[\/\s]/g, '');
  
  // Se já tem 8 dígitos, assume DDMMYYYY
  if (digits.length === 8) {
    const day = parseInt(digits.slice(0, 2), 10);
    const month = parseInt(digits.slice(2, 4), 10) - 1; // 0-indexed
    const year = parseInt(digits.slice(4, 8), 10);
    
    // Validação básica
    if (day < 1 || day > 31 || month < 0 || month > 11 || year < 1900 || year > 2100) {
      return 0;
    }
    
    const date = new Date(year, month, day, 12, 0, 0, 0);
    return isNaN(date.getTime()) ? 0 : date.getTime();
  }
  
  // Tenta parsear formato DD/MM/YYYY com barras
  const parts = dateInput.split('/');
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    
    if (day < 1 || day > 31 || month < 0 || month > 11 || year < 1900 || year > 2100) {
      return 0;
    }
    
    const date = new Date(year, month, day, 12, 0, 0, 0);
    return isNaN(date.getTime()) ? 0 : date.getTime();
  }
  
  return 0;
}

export function formatTimestampToBrDate(timestamp: number | Date | null | undefined): string {
  if (!timestamp) return '';
  
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (isNaN(date.getTime())) return '';
  
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  
  return `${day}/${month}/${year}`;
}
