---
name: YME Quality Management Design System
description: Official design tokens and interface standards for Young Minho Enterprise audit and quality control.
colors:
  primary: "#151e33"
  primary-hover: "#0b1220"
  accent: "#ff6ef6"
  accent-hover: "#f472b6"
  neutral-dark: "#0b1220"
  neutral-bg: "#f8fafc"
  neutral-card: "#ffffff"
  border: "#e2e8f0"
  border-subtle: "#cbd5e1"
  success: "#10b981"
  success-bg: "#ecfdf5"
  warning: "#f59e0b"
  warning-bg: "#fffbeb"
  danger: "#ef4444"
  danger-bg: "#fef2f2"
typography:
  display:
    fontFamily: "'Open Sans', system-ui, -apple-system, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 900
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "'Open Sans', system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Open Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "'Open Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 800
    letterSpacing: "0.08em"
    textTransform: "uppercase"
  micro:
    fontFamily: "'Open Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.625rem"
    fontWeight: 700
    letterSpacing: "0.05em"
  nano:
    fontFamily: "'Open Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.5625rem"
    fontWeight: 700
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.neutral-dark}"
    rounded: "{rounded.sm}"
    padding: "10px 20px"
  button-secondary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "10px 20px"
---

# Design System & Guidelines

## Overview

O Design System da Young Minho Enterprise (YME) rege a experiência visual e funcional das ferramentas de auditoria e gestão da qualidade. O seu propósito é transmitir solidez institucional, rigor metodológico e alta densidade de informação com clareza imediata.

## Colors

- **Primary (`#151e33`)**: Azul Navy institucional profundo. Utilizado no cabeçalho, barras de destaque, cabeçalhos de tabelas e botões secundários.
- **Accent (`#ff6ef6`)**: Rosa vibrante oficial YME. Utilizado para elementos ativos, badges de destaque no 3.º Quadrimestre, botões de ação prioritária e indicadores de progresso.
- **Neutros (`#f8fafc`, `#ffffff`, `#0b1220`)**: Superfícies de alto contraste para leitura sem fadiga visual.
- **Semânticos**:
  - Sucesso: `#10b981` (Concluído / Atingido)
  - Alerta: `#f59e0b` (Em Execução / Parcial)
  - Erro/Bloqueio: `#ef4444` (Não Cumpre / Bloqueado)

## Typography

- **Família Tipográfica**: Open Sans / Inter com renderização nítida em display.
- **Hierarquia**:
  - **Títulos Display**: Caixa alta, tracking apertado (`tracking-tight`), peso 900.
  - **Secções e Subtítulos**: Caixa alta, tracking expandido (`tracking-widest`), peso 800.
  - **Corpo e Tabelas**: Peso 600-700 para leitura rápida de métricas e IDs (`OBJ.123`).
  - **Monospaçado**: Números de auditoria e percentagens em fonte mono-alinhada.

## Layout

- Grid responsivo com 12 colunas e contenção máxima em `max-w-7xl`.
- Layout em esteira com separação clara de responsabilidades:
  - Header institucional com identificação de utilizador e alternância rápida.
  - Sub-vistas com navegação lateral (Sidebar) ou tabs superiores.
  - Tabelas ricas de dados com scroll horizontal e colunas fixas / destacadas.

## Elevation & Depth

- Sombras subtis (`shadow-sm`, `shadow-md`) combinadas com contornos nítidos de 1px ou 2px (`border-slate-200`, `border-slate-800`).
- Sem fundos de gradiente ou efeitos borrados excessivos; contraste sólido e profissional.

## Shapes

- Cantos ligeiramente arredondados (4px para botões/badges, 8px a 12px para cartões e modais).
- Pílulas (`rounded-full`) reservadas unicamente para estados de auditoria e badges de estado binário.

## Components

1. **Header Institucional**: Identidade YME com barra rosa neon de 4px na base, seletor de departamento dinâmico para auditores e indicador de bloqueio para diretores.
2. **Cards de Métricas Executivas**: Métrica principal em tamanho grande (2xl/3xl) com legenda superior em microcopy uppercase.
3. **Tabela de 22 Colunas**: Cabeçalho fixo (sticky), colunas do período auditado com iluminação de fundo (`bg-purple-950` / `bg-pink-100`) e destaque tipográfico.
4. **Formulário de Auditoria Unificada**: Sistema de 3 botões por critério (*Cumpre*, *Cumpre Parcialmente*, *Não Cumpre*) com campo obrigatório de justificação em caso de não-conformidade.

## Do's and Don'ts

### Do's
- Usar sempre a cor `#ff6ef6` para destacar o quadrimestre ativo e elementos clicáveis principais.
- Manter as colunas da tabela de 22 colunas estritamente ordenadas de acordo com a folha Excel padrão.
- Validar que números decimais e percentuais têm formato uniforme (ex: `0.70` / `70%`).

### Don'ts
- Não usar gradientes de texto em títulos.
- Não usar cantos excessivamente arredondados em tabelas de dados técnicos.
- Não permitir que um diretor de departamento aceda a outro departamento.
