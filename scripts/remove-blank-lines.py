#!/usr/bin/env python3
"""
Script para remover linhas em branco de um arquivo Markdown.
Uso: python scripts/remove-blank-lines.py <arquivo_entrada> [arquivo_saida]
Se arquivo_saida não for informado, sobrescreve o arquivo original.
"""

import sys
from pathlib import Path


def remove_blank_lines(input_path: Path, output_path: Path | None = None) -> None:
    """
    Remove linhas em branco (vazias ou apenas espaços) e linhas que contenham as palavras "entry", "git", "(.venv)", "at", "<blockquote>" ou "</blockquote>" de um arquivo.
    """
    if not input_path.exists():
        print(f"❌ Arquivo não encontrado: {input_path}")
        sys.exit(1)

    # Ler conteúdo
    content = input_path.read_text(encoding='utf-8')
    original_lines = content.splitlines()
    
    # Palavras-chave para excluir (case-insensitive)
    exclude_keywords = ['entry', 'git', '(.venv)', 'at', '<blockquote>', '</blockquote>']
    
    # Filtrar linhas não vazias e que não contenham palavras-chave
    filtered_lines = [
        line for line in original_lines 
        if line.strip() != '' and not any(keyword in line.lower() for keyword in exclude_keywords)
    ]
    
    # Estatísticas
    removed = len(original_lines) - len(filtered_lines)
    
    # Definir saída
    if output_path is None:
        output_path = input_path
        print(f"⚠️  Sobrescrevendo arquivo original: {input_path}")
    else:
        print(f"📝 Salvando em: {output_path}")
    
    # Escrever resultado
    output_content = '\n'.join(filtered_lines)
    # Garantir que termina com newline (padrão POSIX)
    if output_content and not output_content.endswith('\n'):
        output_content += '\n'
    
    output_path.write_text(output_content, encoding='utf-8')
    
    print(f"✅ Concluído: {removed} linha(s) removida(s)")
    print(f"   Linhas originais: {len(original_lines)}")
    print(f"   Linhas finais:    {len(filtered_lines)}")


def main() -> None:
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    
    input_file = Path(sys.argv[1])
    output_file = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    
    remove_blank_lines(input_file, output_file)


if __name__ == '__main__':
    main()
