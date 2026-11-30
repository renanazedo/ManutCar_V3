#!/usr/bin/env python3
"""
Script para reduzir tamanho de arquivos Markdown mantendo legibilidade para IA.
Uso: python scripts/remove-blank-lines.py <arquivo_entrada> [arquivo_saida] [--opcoes]

Opções:
  --no-blank-lines        Remove linhas em branco (padrão: True)
  --no-keywords           Remove linhas com palavras-chave (padrão: True)
  --no-html-comments      Remove comentários HTML (padrão: True)
  --no-excessive-blank    Colapsa múltiplas linhas em branco em uma (padrão: True)
  --no-yaml-frontmatter   Remove YAML front matter (padrão: False)
  --no-images             Remove referências de imagens, mantém alt text (padrão: False)
  --no-toc                Remove tabela de conteúdos (padrão: False)
  --no-footnotes          Remove rodapés/referências (padrão: False)
  --keywords LISTA        Palavras-chave para excluir (padrão: entry,git,(.venv),at,<blockquote>,</blockquote>)
  --aggressive            Ativa todas as opções de redução (exceto --no-yaml-frontmatter, --no-images)
"""

import sys
import re
from pathlib import Path
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class MarkdownCleanerConfig:
    remove_blank_lines: bool = True
    remove_keyword_lines: bool = True
    remove_html_comments: bool = True
    collapse_excessive_blank: bool = True
    remove_yaml_frontmatter: bool = False
    remove_images: bool = False
    remove_toc: bool = False
    remove_footnotes: bool = False
    keywords: list[str] = field(default_factory=lambda: [
        'entry', 'git', '(.venv)', 'at', '<blockquote>', '</blockquote>'
    ])
    aggressive: bool = False

    def __post_init__(self):
        if self.aggressive:
            self.remove_blank_lines = True
            self.remove_keyword_lines = True
            self.remove_html_comments = True
            self.collapse_excessive_blank = True
            self.remove_toc = True
            self.remove_footnotes = True


class MarkdownCleaner:
    def __init__(self, config: MarkdownCleanerConfig):
        self.config = config
        self.stats = {
            'original_lines': 0,
            'final_lines': 0,
            'blank_removed': 0,
            'keyword_removed': 0,
            'html_comments_removed': 0,
            'yaml_removed': 0,
            'images_removed': 0,
            'toc_removed': 0,
            'footnotes_removed': 0,
            'excessive_blank_collapsed': 0,
        }

    def clean(self, content: str) -> str:
        self.stats['original_lines'] = len(content.splitlines())
        lines = content.splitlines()

        # 1. Remover YAML front matter (--- no início do arquivo)
        if self.config.remove_yaml_frontmatter:
            lines = self._remove_yaml_frontmatter(lines)

        # 2. Remover comentários HTML
        if self.config.remove_html_comments:
            lines = self._remove_html_comments(lines)

        # 3. Remover TOC (Table of Contents)
        if self.config.remove_toc:
            lines = self._remove_toc(lines)

        # 4. Remover rodapés/referências
        if self.config.remove_footnotes:
            lines = self._remove_footnotes(lines)

        # 5. Remover imagens (mantém alt text)
        if self.config.remove_images:
            lines = self._remove_images(lines)

        # 6. Remover linhas com palavras-chave
        if self.config.remove_keyword_lines:
            lines = self._remove_keyword_lines(lines)

        # 7. Remover linhas em branco
        if self.config.remove_blank_lines:
            lines = self._remove_blank_lines(lines)

        # 8. Colapsar múltiplas linhas em branco consecutivas
        if self.config.collapse_excessive_blank:
            lines = self._collapse_excessive_blank(lines)

        self.stats['final_lines'] = len(lines)
        return '\n'.join(lines) + ('\n' if lines else '')

    def _remove_yaml_frontmatter(self, lines: list[str]) -> list[str]:
        if len(lines) < 2:
            return lines
        if lines[0].strip() == '---':
            for i, line in enumerate(lines[1:], 1):
                if line.strip() == '---':
                    removed = i + 1
                    self.stats['yaml_removed'] = removed
                    return lines[removed:]
        return lines

    def _remove_html_comments(self, lines: list[str]) -> list[str]:
        # Remove comentários HTML de linha inteira ou inline
        cleaned = []
        in_comment = False
        for line in lines:
            original = line
            # Remover comentários completos na linha
            line = re.sub(r'<!--.*?-->', '', line)
            # Lidar com comentários multi-linha
            if '<!--' in line and '-->' not in line:
                in_comment = True
                line = line[:line.index('<!--')]
            elif in_comment and '-->' in line:
                in_comment = False
                line = line[line.index('-->') + 3:]
            elif in_comment:
                line = ''
            
            if line != original:
                self.stats['html_comments_removed'] += 1
            if line.strip() or not self.config.remove_blank_lines:
                cleaned.append(line)
        return cleaned

    def _remove_toc(self, lines: list[str]) -> list[str]:
        # Detecta e remove seções de TOC comuns
        cleaned = []
        in_toc = False
        toc_patterns = [
            r'^#+\s*(table of contents|sumário|índice|toc)\s*$',
            r'^\[toc\]$',
            r'^\{\{toc\}\}$',
        ]
        toc_regex = [re.compile(p, re.IGNORECASE) for p in toc_patterns]
        
        for line in lines:
            # Verificar início de TOC
            if any(r.match(line.strip()) for r in toc_regex):
                in_toc = True
                self.stats['toc_removed'] += 1
                continue
            
            # Verificar fim de TOC (próximo heading ou lista não-TOC)
            if in_toc:
                if re.match(r'^#+\s', line) or (line.strip() and not re.match(r'^[\s\-*\d\.]+\s', line)):
                    in_toc = False
                else:
                    self.stats['toc_removed'] += 1
                    continue
            
            cleaned.append(line)
        return cleaned

    def _remove_footnotes(self, lines: list[str]) -> list[str]:
        # Remove definições de footnotes [^1]: e referências [^1]
        cleaned = []
        in_footnotes = False
        for line in lines:
            # Seção de footnotes (geralmente no final)
            if re.match(r'^\[\^\d+\]:\s', line.strip()):
                in_footnotes = True
                self.stats['footnotes_removed'] += 1
                continue
            if in_footnotes:
                if line.strip() == '' or re.match(r'^\[\^\d+\]:\s', line.strip()):
                    self.stats['footnotes_removed'] += 1
                    continue
                else:
                    in_footnotes = False
            # Referências inline [^1] - mantém o texto, remove só a ref
            if '[' in line and ']' in line:
                line = re.sub(r'\[\^\d+\]', '', line)
            cleaned.append(line)
        return cleaned

    def _remove_images(self, lines: list[str]) -> list[str]:
        # Remove ![alt](url) mantendo apenas o alt text
        cleaned = []
        for line in lines:
            original = line
            # Substituir ![alt](url) por alt text
            line = re.sub(r'!\[([^\]]*)\]\([^)]+\)', r'\1', line)
            # Remover imagens de referência ![alt][ref]
            line = re.sub(r'!\[([^\]]*)\]\[[^\]]+\]', r'\1', line)
            if line != original:
                self.stats['images_removed'] += 1
            cleaned.append(line)
        return cleaned

    def _remove_keyword_lines(self, lines: list[str]) -> list[str]:
        cleaned = []
        for line in lines:
            if any(keyword in line.lower() for keyword in self.config.keywords):
                self.stats['keyword_removed'] += 1
                continue
            cleaned.append(line)
        return cleaned

    def _remove_blank_lines(self, lines: list[str]) -> list[str]:
        cleaned = []
        for line in lines:
            if line.strip() == '':
                self.stats['blank_removed'] += 1
                continue
            cleaned.append(line)
        return cleaned

    def _collapse_excessive_blank(self, lines: list[str]) -> list[str]:
        if not lines:
            return lines
        cleaned = [lines[0]]
        blank_count = 0
        for line in lines[1:]:
            if line.strip() == '':
                blank_count += 1
                if blank_count == 1:
                    cleaned.append(line)
            else:
                blank_count = 0
                cleaned.append(line)
        self.stats['excessive_blank_collapsed'] = max(0, blank_count - 1)
        return cleaned

    def print_stats(self) -> None:
        print(f"\n📊 Estatísticas de limpeza:")
        print(f"   Linhas originais:     {self.stats['original_lines']}")
        print(f"   Linhas finais:        {self.stats['final_lines']}")
        print(f"   Redução:              {self.stats['original_lines'] - self.stats['final_lines']} linhas ({((self.stats['original_lines'] - self.stats['final_lines']) / max(1, self.stats['original_lines']) * 100):.1f}%)")
        if self.stats['blank_removed']:
            print(f"   Linhas em branco:     {self.stats['blank_removed']}")
        if self.stats['keyword_removed']:
            print(f"   Palavras-chave:       {self.stats['keyword_removed']}")
        if self.stats['html_comments_removed']:
            print(f"   Comentários HTML:     {self.stats['html_comments_removed']}")
        if self.stats['yaml_removed']:
            print(f"   YAML front matter:    {self.stats['yaml_removed']}")
        if self.stats['images_removed']:
            print(f"   Imagens processadas:  {self.stats['images_removed']}")
        if self.stats['toc_removed']:
            print(f"   TOC removido:         {self.stats['toc_removed']}")
        if self.stats['footnotes_removed']:
            print(f"   Rodapés removidos:    {self.stats['footnotes_removed']}")
        if self.stats['excessive_blank_collapsed']:
            print(f"   Linhas em branco colapsadas: {self.stats['excessive_blank_collapsed']}")


def parse_args() -> tuple[Path, Optional[Path], MarkdownCleanerConfig]:
    import argparse
    
    parser = argparse.ArgumentParser(
        description='Reduz tamanho de arquivos Markdown mantendo legibilidade para IA',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__
    )
    parser.add_argument('input', help='Arquivo Markdown de entrada')
    parser.add_argument('output', nargs='?', help='Arquivo de saída (padrão: sobrescreve original)')
    parser.add_argument('--no-blank-lines', action='store_false', dest='remove_blank_lines', help='Não remover linhas em branco')
    parser.add_argument('--no-keywords', action='store_false', dest='remove_keyword_lines', help='Não remover linhas com palavras-chave')
    parser.add_argument('--no-html-comments', action='store_false', dest='remove_html_comments', help='Não remover comentários HTML')
    parser.add_argument('--no-excessive-blank', action='store_false', dest='collapse_excessive_blank', help='Não colapsar múltiplas linhas em branco')
    parser.add_argument('--no-yaml-frontmatter', action='store_true', dest='remove_yaml_frontmatter', help='Remover YAML front matter')
    parser.add_argument('--no-images', action='store_true', dest='remove_images', help='Remover referências de imagens (mantém alt text)')
    parser.add_argument('--no-toc', action='store_true', dest='remove_toc', help='Remover tabela de conteúdos')
    parser.add_argument('--no-footnotes', action='store_true', dest='remove_footnotes', help='Remover rodapés/referências')
    parser.add_argument('--keywords', help='Palavras-chave separadas por vírgula')
    parser.add_argument('--aggressive', action='store_true', help='Ativa todas as opções de redução máxima')
    
    args = parser.parse_args()
    
    config = MarkdownCleanerConfig(
        remove_blank_lines=args.remove_blank_lines,
        remove_keyword_lines=args.remove_keyword_lines,
        remove_html_comments=args.remove_html_comments,
        collapse_excessive_blank=args.collapse_excessive_blank,
        remove_yaml_frontmatter=args.remove_yaml_frontmatter,
        remove_images=args.remove_images,
        remove_toc=args.remove_toc,
        remove_footnotes=args.remove_footnotes,
        aggressive=args.aggressive,
    )
    
    if args.keywords:
        config.keywords = [k.strip().lower() for k in args.keywords.split(',')]
    
    input_path = Path(args.input)
    output_path = Path(args.output) if args.output else None
    
    return input_path, output_path, config


def main() -> None:
    input_path, output_path, config = parse_args()
    
    if not input_path.exists():
        print(f"❌ Arquivo não encontrado: {input_path}")
        sys.exit(1)
    
    # Adicionar "error" às palavras-chave se o arquivo for resumo_atividade.md
    if input_path.name.lower() == 'resumo_atividade.md':
        if 'error' not in config.keywords:
            config.keywords.append('error')
            print(f"🔍 Palavra-chave 'error' adicionada automaticamente para {input_path.name}")
    
    content = input_path.read_text(encoding='utf-8')
    
    cleaner = MarkdownCleaner(config)
    cleaned_content = cleaner.clean(content)
    
    if output_path is None:
        output_path = input_path
        print(f"⚠️  Sobrescrevendo arquivo original: {input_path}")
    else:
        print(f"📝 Salvando em: {output_path}")
    
    output_path.write_text(cleaned_content, encoding='utf-8')
    
    cleaner.print_stats()
    print(f"\n✅ Concluído!")


if __name__ == '__main__':
    main()
