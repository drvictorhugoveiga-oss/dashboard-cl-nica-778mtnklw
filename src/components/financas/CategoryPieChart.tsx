import { useMemo } from 'react'
import { PieChart as PieChartIcon, Inbox } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from '@/components/ui/chart'
import { PieChart, Pie, Cell } from 'recharts'

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

// Paleta usada nas fatias (a categoria destacada recebe a cor âmbar).
// Usada como padrão em saídas ou outros gráficos genéricos.
const SLICE_COLORS = [
  '#3b82f6', // azul
  '#8b5cf6', // violeta
  '#ec4899', // rosa
  '#14b8a6', // teal
  '#e11d48', // vermelho
  '#84cc16', // lima
  '#f97316', // laranja
  '#06b6d4', // ciano
  '#a855f7', // roxo
  '#64748b', // cinza
]

// Paleta para Entradas (ganhos): SEM vermelho/rosa avermelhado e SEM tons parecidos em
// posições vizinhas — alterna famílias de matiz (âmbar → azul → lima → violeta → laranja
// → teal → magenta → ciano → ardósia), inclusive na volta (ardósia ↔ âmbar).
export const REVENUE_SLICE_COLORS = [
  '#f59e0b', // âmbar (quente)
  '#3b82f6', // azul (frio)
  '#84cc16', // lima (verde-amarelado)
  '#8b5cf6', // violeta
  '#f97316', // laranja
  '#14b8a6', // teal
  '#ec4899', // magenta / rosa
  '#06b6d4', // ciano
  '#64748b', // ardósia neutro
]

// Cores FIXAS por categoria da aba Entradas (pedidas pelo usuário): a chave é o nome
// da categoria normalizado (minúsculas, sem acentos), então funcionam com qualquer
// grafia ("Planos", "planos", "PLANOS"...). Aplicadas ANTES da paleta sequencial.
export const REVENUE_FIXED_COLORS: Record<string, string> = {
  planos: '#10b981', // verde (esmeralda)
  consultas: '#3b82f6', // azul
  particulares: '#f97316', // laranja
  outros: '#8b5cf6', // roxo
}

// Cores FIXAS por categoria da aba Saídas (pedidas pelo usuário). Mesma regra de casamento
// da aba Entradas: nome normalizado (minúsculas, sem acentos).
export const SAIDA_FIXED_COLORS: Record<string, string> = {
  repasse: '#ef4444', // vermelho
  salario: '#3b82f6', // azul
  bonus: '#a855f7', // roxo
  'decimo terceiro': '#6b7280', // cinza
  impostos: '#f97316', // laranja
  'vale refeicao': '#1f2937', // preto (grafite, legível sobre fundo escuro)
  'vale transporte': '#1f2937', // preto (grafite, legível sobre fundo escuro)
}

// Paleta de fallback para as demais categorias de Saídas: SEM vermelho e sem as cores
// fixas acima (o gráfico filtra as que já estiverem em uso no mês).
export const SAIDA_SLICE_COLORS = [
  '#14b8a6', // teal
  '#84cc16', // lima
  '#ec4899', // rosa
  '#06b6d4', // ciano
  '#eab308', // amarelo
  '#8b5cf6', // violeta
  '#10b981', // esmeralda
  '#6366f1', // índigo
]

/** Normaliza o nome da categoria para casamento fixo: minúsculas, sem acentos, sem espaços extras. */
export function normalizeCategoryName(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

// Modo "sequential": as cores seguem a ordem das fatias (maior primeiro), de modo que
// fatias vizinhas recebem cores vizinhas da paleta — projetada para alternar famílias.
// Repetição só ocorre após esgotar a paleta e nunca entre fatias vizinhas
// (inclusive entre a última e a primeira).
export function assignSequentialFills(count: number, palette: string[]): string[] {
  const fills: string[] = []
  for (let i = 0; i < count; i++) {
    let color = palette[i % palette.length]
    if (i >= palette.length) {
      const prev = fills[i - 1]
      const first = fills[0]
      if (color === prev || color === first) {
        color = palette.find((c) => c !== prev && c !== first) ?? color
      }
    }
    fills.push(color)
  }
  return fills
}

export interface CategorySlice {
  name: string
  value: number
}

export function CategoryPieChart({
  title,
  description,
  period,
  slices,
  highlight,
  emptyIcon,
  palette = SLICE_COLORS,
  colorMode = 'hash',
  fixedColors,
}: {
  /** Título do gráfico, ex.: "Distribuição das Entradas". */
  title: string
  /** Descrição curta abaixo do título. */
  description: string
  /** Competência aplicada (yyyy-MM) exibida como badge. */
  period?: string
  /** Fatias por categoria: { name, value }. Categorias com valor 0 são ignoradas. */
  slices: CategorySlice[]
  /** Fatia destacada (recebe a cor âmbar), ex.: "Impostos". */
  highlight?: string
  /** Ícone exibido quando não há dados no período. */
  emptyIcon?: React.ReactNode
  /** Paleta de cores opcional para as fatias. */
  palette?: string[]
  /**
   * Modo de atribuição de cores. "sequential" (padrão quando houver paleta
   * explícita, ex. Entradas) segue a ordem das fatias; "hash" mantém a cor
   * estável por categoria (usado na aba Saídas, que não deve mudar).
   */
  colorMode?: 'sequential' | 'hash'
  /**
   * Mapa opcional de cores FIXAS por categoria (chave = nome normalizado).
   * Quando a categoria existe no mapa, recebe sempre essa cor, independente
   * da posição. Usado na aba Entradas (REVENUE_FIXED_COLORS). A paleta do
   * fallback sequencial evita as cores fixas em uso, quando possível.
   */
  fixedColors?: Record<string, string>
}) {
  const total = useMemo(() => slices.reduce((sum, s) => sum + s.value, 0), [slices])

  const chartData = useMemo(() => {
    if (total === 0) return []
    // Maior fatia primeiro, mas a fatia destacada (ex.: Impostos) vem na frente.
    const ordered = [...slices]
      .filter((s) => s.value > 0)
      .sort((a, b) => {
        if (highlight) {
          if (a.name === highlight) return -1
          if (b.name === highlight) return 1
        }
        return b.value - a.value
      })
    // No modo "sequential" as cores seguem a ordem das fatias (paleta projetada para
    // alternar famílias de matiz e nunca repetir em vizinhas). No modo "hash" a cor é
    // estável por categoria — mantido na aba Saídas, que não deve mudar.
    // Cores fixas (Entradas) têm precedência: o fallback sequencial usa uma paleta
    // sem as cores fixas já em uso, para não colidir com elas (quando sobram >= 2 opções).
    const usedFixedColors = new Set(
      ordered
        .map((s) => fixedColors?.[normalizeCategoryName(s.name)])
        .filter((c): c is string => Boolean(c)),
    )
    const fallbackPalette = palette.filter((c) => !usedFixedColors.has(c))
    const sequentialPalette = fallbackPalette.length >= 2 ? fallbackPalette : palette
    const sequentialFills =
      colorMode === 'sequential' ? assignSequentialFills(ordered.length, sequentialPalette) : null
    let sequentialIdx = 0
    return ordered.map((s) => {
      let fill: string
      const fixedFill = fixedColors?.[normalizeCategoryName(s.name)]
      if (fixedFill) {
        fill = fixedFill
      } else if (highlight && s.name === highlight) {
        fill = '#f59e0b' // âmbar de destaque (ex.: Impostos, aba Saídas)
      } else if (sequentialFills) {
        fill = sequentialFills[sequentialIdx++]
      } else {
        fill = sequentialPalette[(s.name.charCodeAt(0) + s.name.length) % sequentialPalette.length]
      }
      return {
        name: s.name,
        value: s.value,
        fill,
        percentage: (s.value / total) * 100,
      }
    })
  }, [slices, total, highlight, palette, colorMode, fixedColors])

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <PieChartIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            {title}
          </span>
          <Badge variant="outline" className="font-normal text-xs">
            Competência {period || 'Geral'}
          </Badge>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        {chartData.length > 0 ? (
          <div className="space-y-4">
            <ChartContainer config={chartConfigFrom(chartData)} className="h-[230px] w-full">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                >
                  {chartData.map((entry) => (
                    <Cell key={`cell-${entry.name}`} fill={entry.fill} />
                  ))}
                </Pie>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(v: number) => {
                        const pct = total > 0 ? ((v / total) * 100).toFixed(1) : '0'
                        return (
                          <span className="flex items-center gap-2">
                            <strong>{formatCurrency(v)}</strong>
                            <span className="text-xs text-muted-foreground">({pct}%)</span>
                          </span>
                        )
                      }}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent />} />
              </PieChart>
            </ChartContainer>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t">
              {chartData.map((s) => (
                <div
                  key={s.name}
                  className="p-2 rounded bg-muted/40 border text-xs"
                  style={{ borderColor: `${s.fill}40` }}
                >
                  <p className="text-muted-foreground truncate" title={s.name}>
                    {s.name}
                  </p>
                  <p className="font-bold" style={{ color: s.fill }}>
                    {s.percentage.toFixed(1)}%
                  </p>
                  <p className="text-[11px] text-muted-foreground">{formatCurrency(s.value)}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="h-[230px] flex flex-col items-center justify-center text-muted-foreground text-sm">
            {emptyIcon || <Inbox className="size-8 mb-2 opacity-40" />}
            Nenhum lançamento registrado para este mês
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function chartConfigFrom(data: Array<{ name: string; fill: string }>) {
  return Object.fromEntries(data.map((s) => [s.name, { label: s.name, color: s.fill }]))
}
