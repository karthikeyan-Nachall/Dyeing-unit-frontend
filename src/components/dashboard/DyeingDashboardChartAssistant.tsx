import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  smartChartsClient,
  type GenerateChartRequestBody,
  type GenerateChartResponse,
  presetsForChartKind,
  renderChartLive,
  SMART_CHART_TYPE_OPTIONS,
  type SmartChartDrillDown,
  type SmartChartDrillDownLevel,
  type SmartChartPresetId,
  type SmartChartType,
} from '@/api/smartChartsClient';
import { SMART_CHARTS_BASE_URL } from '@/lib/constants';
import {
  chartAxisFieldCopy,
  chartPresetNeedsExtraMeasures,
  parseCommaSeparatedColumnNames,
} from '@/lib/chartAxisUi';
import { dashboardSavedSmartChartsService, dashboardSavedSmartTablesService } from '@/services/api';
import { ChartMicroPreview } from '@/components/smartCharts/ChartMicroPreview';
import { ChartInlinePickerSelect } from '@/components/dashboard/ChartInlinePickerSelect';
import './dyeing-dashboard-chart-assistant.css';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  promptForChart?: string;
  /** Echo of the SELECT the server ran for this answer; shown in the table footer. */
  sql?: string;
  /** Total rows the SQL returned (may be > previewData.length if the server truncated). */
  rowCount?: number;
  /** Truncated result rows so "Generate table" can render without an extra round-trip. */
  previewData?: Record<string, unknown>[];
};

type AskResponse = {
  answers?: string;
  sql?: string;
  rowCount?: number;
  previewData?: Record<string, unknown>[];
};

function messageId(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function chartModalHeading(result: GenerateChartResponse): string {
  return result.config.title;
}

/** One rendered drill level shown in place of the parent chart. */
type DrillStep = {
  id: string;
  title: string;
  html: string;
  /** Server config for this level (one entry from `chartResult.drillDown.levels`). */
  level: SmartChartDrillDownLevel;
  /** Value clicked from the previous level (just for breadcrumb display). */
  parentValue: string;
  /**
   * Ordered chain of clicked X values from the parent down to this level's PARENT (one per ancestor).
   * Index 0 = clicked value on the parent chart; index N-1 = clicked value on the previous drill chart.
   * Mapped POSITIONALLY against the next level's `parentColumns` for `parentValues` substitution.
   */
  ancestorValues: string[];
};

/** One user-defined drill row in the chat picker (N rows = N drill levels). */
type DrillLevelInput = {
  id: string;
  chartType: SmartChartType;
  chartPreset: SmartChartPresetId;
  columnX: string;
  columnY: string;
};

function newDrillLevelInput(): DrillLevelInput {
  return { id: messageId(), chartType: 'bar', chartPreset: '', columnX: '', columnY: '' };
}

export default function DyeingDashboardChartAssistant() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi, ask me anything about your dyeing dashboard data. After my answer, you can generate a chart or table from that question.',
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [chartGenerating, setChartGenerating] = useState(false);
  const [pendingChartMessage, setPendingChartMessage] = useState<ChatMessage | null>(null);
  const [selectedChartType, setSelectedChartType] = useState<SmartChartType>('bar');
  /** Matches server `chartPreset` (Archive `CHART_RENDER_PRESETS`). Empty = default styling. */
  const [selectedChartPreset, setSelectedChartPreset] = useState<SmartChartPresetId>('');
  /** What to plot on X / categories (any wording — matched to query columns). */
  const [chartColumnX, setChartColumnX] = useState('');
  const [chartColumnY, setChartColumnY] = useState('');
  /** Comma-separated extra measures for stacked / dual-axis variants (same fuzzy matching). */
  const [chartExtraMeasures, setChartExtraMeasures] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [chartResult, setChartResult] = useState<GenerateChartResponse | null>(null);
  const [chartError, setChartError] = useState<string | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  /** Assistant message id whose bubble shows the inline chart-type form. */
  const [chartPickerForMessageId, setChartPickerForMessageId] = useState<string | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  /** Drill-down inputs: shown only when `drillEnabled` is on. Each entry = one level (N rows = N levels). */
  const [drillEnabled, setDrillEnabled] = useState(false);
  const [drillLevels, setDrillLevels] = useState<DrillLevelInput[]>([newDrillLevelInput()]);
  /** Sequence of rendered drill levels currently shown (in place of the parent). */
  const [drillStack, setDrillStack] = useState<DrillStep[]>([]);
  const [drillBusy, setDrillBusy] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);
  /** Assistant message currently displayed in the table modal (null = closed). */
  const [tableMessage, setTableMessage] = useState<ChatMessage | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chartModalTitleId = useId();
  const tableModalTitleId = useId();

  const canSend = useMemo(() => input.trim().length > 0 && !loading, [input, loading]);

  const axisUi = useMemo(() => chartAxisFieldCopy(selectedChartType), [selectedChartType]);

  const extraMeasuresList = useMemo(
    () => parseCommaSeparatedColumnNames(chartExtraMeasures),
    [chartExtraMeasures],
  );

  const needsExtraMeasures = chartPresetNeedsExtraMeasures(selectedChartPreset);

  const chartFieldsReady = useMemo(() => {
    const x = chartColumnX.trim();
    const y = chartColumnY.trim();
    if (!x || !y) return false;
    if (needsExtraMeasures && extraMeasuresList.length === 0) return false;
    return true;
  }, [chartColumnX, chartColumnY, needsExtraMeasures, extraMeasuresList.length]);

  const scrollToBottom = () => {
    window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
  };

  useEffect(() => {
    if (chartPickerForMessageId) scrollToBottom();
  }, [chartPickerForMessageId]);

  const onAsk = useCallback(async () => {
    if (!SMART_CHARTS_BASE_URL) {
      setError('Set VITE_SMART_CHARTS_URL in .env (e.g. http://localhost:3020).');
      return;
    }
    const prompt = input.trim();
    if (!prompt) return;

    const userMessage: ChatMessage = { id: messageId(), role: 'user', content: prompt };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setError(null);
    setLoading(true);
    scrollToBottom();

    try {
      const res = await smartChartsClient.post<AskResponse>('/ask', { prompt });
      const answer = res.data.answers?.trim() || 'I did not receive an answer.';
      const assistantMessage: ChatMessage = {
        id: messageId(),
        role: 'assistant',
        content: answer,
        promptForChart: prompt,
        sql: res.data.sql,
        rowCount: res.data.rowCount,
        previewData: Array.isArray(res.data.previewData) ? res.data.previewData : undefined,
      };
      setMessages((prev) => [...prev, assistantMessage]);
      scrollToBottom();
    } catch (e: unknown) {
      const ax = e as { response?: { data?: { error?: string; detail?: string } } };
      const msg =
        ax.response?.data?.detail ||
        ax.response?.data?.error ||
        (e instanceof Error ? e.message : 'Request failed');
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [input]);

  const openChartPicker = useCallback((message: ChatMessage) => {
    const prompt = message.promptForChart?.trim();
    if (!prompt) {
      setChartError('No question is attached to this answer.');
      setChartPickerForMessageId(message.id);
      return;
    }
    setPendingChartMessage(message);
    setChartPickerForMessageId(message.id);
    setChartError(null);
    setChartResult(null);
    setChartOpen(false);
    setChartColumnX('');
    setChartColumnY('');
    setChartExtraMeasures('');
    setDrillEnabled(false);
    setDrillLevels([newDrillLevelInput()]);
    setDrillStack([]);
    setDrillError(null);
  }, []);

  const closeChartModal = useCallback(() => {
    setChartOpen(false);
    setPendingChartMessage(null);
    setChartPickerForMessageId(null);
    setChartResult(null);
    setChartError(null);
    setChartGenerating(false);
    setSaveMsg(null);
    setDrillStack([]);
    setDrillError(null);
    setDrillBusy(false);
  }, []);

  const dismissInlineChartPicker = useCallback(() => {
    setChartPickerForMessageId(null);
    setChartError(null);
    setPendingChartMessage(null);
  }, []);

  const openTableModal = useCallback((message: ChatMessage) => {
    setTableMessage(message);
  }, []);

  const closeTableModal = useCallback(() => {
    setTableMessage(null);
  }, []);

  const runGenerateChart = useCallback(async () => {
    if (!SMART_CHARTS_BASE_URL) {
      setError('Set VITE_SMART_CHARTS_URL in .env (e.g. http://localhost:3020).');
      return;
    }
    const prompt = pendingChartMessage?.promptForChart?.trim();
    if (!prompt) return;

    const xKey = chartColumnX.trim();
    const yKey = chartColumnY.trim();
    if (!xKey || !yKey) {
      setChartError('Enter something for both axes (any wording — e.g. date and cost).');
      return;
    }
    const presetNeedsExtra = chartPresetNeedsExtraMeasures(selectedChartPreset);
    const seriesKeys = presetNeedsExtra ? parseCommaSeparatedColumnNames(chartExtraMeasures) : [];
    if (presetNeedsExtra && seriesKeys.length === 0) {
      const raw = chartExtraMeasures.trim();
      const looseParts = raw.split(',').map((s) => s.trim());
      const hadCommaNoise =
        raw.includes(',') && looseParts.some((p) => p === '');
      setChartError(
        hadCommaNoise
          ? 'Fix extra measures: remove trailing commas and empty slots (use “planned” or “planned, actual”).'
          : 'This variant needs at least one extra measure (e.g. planned or planned, actual).',
      );
      return;
    }

    /** When drill-down is on, validate that every defined level has an X hint. */
    let drillLevelsPayload: GenerateChartRequestBody['drillDown'] | undefined;
    if (drillEnabled) {
      const cleaned = drillLevels
        .map((lvl, i) => ({ ...lvl, index: i + 1 }))
        .filter((lvl) => lvl.columnX.trim().length > 0);
      if (cleaned.length === 0) {
        setChartError(
          'Add at least one drill-down level (e.g. month, customer) — required when drill-down is on.',
        );
        return;
      }
      const blankIdx = drillLevels.findIndex((lvl) => !lvl.columnX.trim());
      if (blankIdx >= 0 && blankIdx < drillLevels.length - 1) {
        setChartError(
          `Drill level ${blankIdx + 1} is empty. Fill its dimension or remove the row before generating.`,
        );
        return;
      }
      drillLevelsPayload = {
        levels: cleaned.map((lvl) => ({
          xHint: lvl.columnX.trim(),
          ...(lvl.columnY.trim() ? { yHint: lvl.columnY.trim() } : {}),
          chartType: lvl.chartType,
          ...(lvl.chartPreset ? { chartPreset: lvl.chartPreset } : {}),
        })),
      };
    }

    setChartGenerating(true);
    setChartError(null);
    setChartResult(null);
    setDrillStack([]);
    setDrillError(null);
    setSaveMsg(null);
    try {
      const body: GenerateChartRequestBody = {
        prompt,
        chartType: selectedChartType,
        xKey,
        yKey,
        ...(selectedChartPreset ? { chartPreset: selectedChartPreset } : {}),
        ...(seriesKeys.length > 0 ? { seriesKeys } : {}),
        ...(drillLevelsPayload ? { drillDown: drillLevelsPayload } : {}),
      };
      const res = await smartChartsClient.post<GenerateChartResponse>('/generate-chart', body);
      setChartResult(res.data);
      setChartOpen(true);
    } catch (e: unknown) {
      const ax = e as { response?: { data?: { error?: string; detail?: string } } };
      const msg =
        ax.response?.data?.detail ||
        ax.response?.data?.error ||
        (e instanceof Error ? e.message : 'Request failed');
      setChartError(msg);
    } finally {
      setChartGenerating(false);
    }
  }, [
    pendingChartMessage,
    selectedChartPreset,
    selectedChartType,
    chartColumnX,
    chartColumnY,
    chartExtraMeasures,
    drillEnabled,
    drillLevels,
  ]);

  /**
   * Drill into the next configured level using the value just clicked on the visible chart.
   * Builds `parentValues` POSITIONALLY from the next level's `parentColumns` chain so the keys
   * always match the SQL placeholders, regardless of what the iframe reports as `xKey`.
   */
  const drillIntoNextLevel = useCallback(
    async (drill: SmartChartDrillDown, clickedXValue: string) => {
      const value = clickedXValue.trim();
      if (!value) return;
      const currentDepth = drillStack.length;
      const nextIndex = currentDepth;
      if (nextIndex >= drill.levels.length) return;
      const nextLevel = drill.levels[nextIndex]!;

      const priorAncestors = drillStack[currentDepth - 1]?.ancestorValues ?? [];
      const ancestorValues = [...priorAncestors, value];
      const parentValuesMap: Record<string, string> = {};
      const cols = nextLevel.parentColumns ?? [];
      const minLen = Math.min(cols.length, ancestorValues.length);
      for (let i = 0; i < minLen; i++) parentValuesMap[cols[i]!] = ancestorValues[i]!;

      const isLast = nextIndex === drill.levels.length - 1;
      setDrillBusy(true);
      setDrillError(null);
      try {
        const out = await renderChartLive({
          sql: nextLevel.sqlTemplate,
          chartType: nextLevel.chartType,
          title: `${nextLevel.title}: ${value}`,
          xKey: nextLevel.xKey,
          yKey: nextLevel.yKey,
          ...(nextLevel.chartPreset ? { chartPreset: nextLevel.chartPreset } : {}),
          ...(chartResult?.chartTheme ? { chartTheme: chartResult.chartTheme } : {}),
          ...(chartResult?.documentCss?.trim() ? { documentCss: chartResult.documentCss } : {}),
          parentValues: parentValuesMap,
          drillEnabled: !isLast,
        });
        if (!out.chartHtml?.trim()) {
          setDrillError('Drill chart returned no HTML.');
          return;
        }
        setDrillStack((prev) => [
          ...prev,
          {
            id: messageId(),
            title: `${nextLevel.title}: ${value}`,
            html: out.chartHtml,
            level: nextLevel,
            parentValue: value,
            ancestorValues,
          },
        ]);
      } catch (e: unknown) {
        const ax = e as { response?: { data?: { error?: string; detail?: string } } };
        const msg =
          ax.response?.data?.detail ||
          ax.response?.data?.error ||
          (e instanceof Error ? e.message : 'Drill render failed');
        setDrillError(msg);
      } finally {
        setDrillBusy(false);
      }
    },
    [chartResult, drillStack],
  );

  /** Listen for `sf-chart-drilldown` messages from any chart iframe and drill into the next configured level. */
  useEffect(() => {
    if (!chartOpen) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; xValue?: unknown } | null;
      if (!data || data.type !== 'sf-chart-drilldown') return;
      const xValue = typeof data.xValue === 'string' ? data.xValue : '';
      if (!xValue) return;
      const drill = chartResult?.drillDown;
      if (!drill || drill.levels.length === 0) return;
      if (drillStack.length >= drill.levels.length) return;
      void drillIntoNextLevel(drill, xValue);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [chartOpen, chartResult, drillStack, drillIntoNextLevel]);

  const popDrillLevel = useCallback(() => {
    setDrillStack((prev) => prev.slice(0, -1));
    setDrillError(null);
  }, []);

  const saveChartToDashboard = useCallback(async () => {
    if (!chartResult?.config?.query) return;
    setSaveBusy(true);
    setSaveMsg(null);
    try {
      await dashboardSavedSmartChartsService.create({
        title: chartResult.config.title,
        chartType: chartResult.config.chartKind,
        xKey: chartResult.config.xKey,
        yKey: chartResult.config.yKey,
        sqlQuery: chartResult.config.query,
        chartThemeJson: chartResult.chartTheme ? JSON.stringify(chartResult.chartTheme) : undefined,
        documentCss: chartResult.documentCss,
        chartHtmlSnapshot: chartResult.chartHtml,
        chartPreset: chartResult.chartPreset,
        chartRenderSpecJson: chartResult.chartRenderSpec
          ? JSON.stringify(chartResult.chartRenderSpec)
          : undefined,
        drillDownJson: chartResult.drillDown ? JSON.stringify(chartResult.drillDown) : undefined,
      });
      setSaveMsg('Saved. Open the Custom Dashboard to see this chart with live data.');
      window.dispatchEvent(new CustomEvent('dyeing-saved-charts-changed'));
    } catch (e: unknown) {
      const ax = e as {
        response?: {
          data?: { error?: { message?: string } | string; message?: string };
        };
        message?: string;
      };
      const d = ax.response?.data;
      const msg =
        (typeof d?.error === 'object' && d?.error?.message) ||
        (typeof d?.error === 'string' ? d.error : undefined) ||
        d?.message ||
        ax.message ||
        'Save failed';
      setSaveMsg(msg);
    } finally {
      setSaveBusy(false);
    }
  }, [chartResult]);

  return (
    <>
      <button
        type="button"
        className="db-chart-assistant-fab"
        aria-expanded={open}
        aria-label={open ? 'Close chatbot' : 'Open chatbot'}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? '✕' : '💬'}
      </button>
      {open ? (
        <div className="db-chart-assistant-panel" role="dialog" aria-label="Dashboard chatbot">
          <div className="db-chart-assistant-head">
            <span>Dashboard chatbot</span>
            <button type="button" className="db-chart-assistant-close" onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>
          <p className="db-chart-assistant-hint">
            Ask a question about your dyeing data. Each reply can be turned into a chart and saved
            to your Custom Dashboard to see it with live data.
          </p>

          <div className="db-chat-messages">
            {messages.map((message) => (
              <div key={message.id} className={`db-chat-row ${message.role}`}>
                <div className="db-chat-bubble">
                  <div className="db-chat-role">{message.role === 'assistant' ? 'Assistant' : 'You'}</div>
                  <div className="db-chat-content">{message.content}</div>
                  {message.role === 'assistant' && message.promptForChart ? (
                    <>
                      <div className="db-chat-action-row">
                        <button
                          type="button"
                          className="db-chat-generate-chart"
                          disabled={chartGenerating}
                          onClick={() => openChartPicker(message)}
                        >
                          Generate chart
                        </button>
                        <button
                          type="button"
                          className="db-chat-generate-table"
                          disabled={!message.previewData || message.previewData.length === 0}
                          onClick={() => openTableModal(message)}
                          title={
                            !message.previewData || message.previewData.length === 0
                              ? 'No rows are available for this answer.'
                              : `View ${message.previewData.length} row${message.previewData.length === 1 ? '' : 's'} as a table`
                          }
                        >
                          Generate table
                        </button>
                      </div>
                      {chartPickerForMessageId === message.id ? (
                        <div className="db-chat-chart-inline" role="group" aria-label="Chart type and variant">
                          <label className="db-chat-chart-inline-label" htmlFor={`chart-type-${message.id}`}>
                            Chart family
                          </label>
                          <ChartInlinePickerSelect<SmartChartType>
                            id={`chart-type-${message.id}`}
                            options={SMART_CHART_TYPE_OPTIONS}
                            value={selectedChartType}
                            disabled={chartGenerating}
                            onChange={(v) => {
                              setSelectedChartType(v);
                              setSelectedChartPreset('');
                              setChartExtraMeasures('');
                            }}
                            renderThumb={(o) => (
                              <span title={`Shape guide: ${o.label}`}>
                                <ChartMicroPreview chartKind={o.value} presetId="" />
                              </span>
                            )}
                            listboxLabel="Chart family options"
                          />
                          <label className="db-chat-chart-inline-label" htmlFor={`chart-preset-${message.id}`}>
                            Variant
                          </label>
                          <ChartInlinePickerSelect<string>
                            id={`chart-preset-${message.id}`}
                            options={presetsForChartKind(selectedChartType).map((o) => ({
                              value: o.id,
                              label: o.label,
                              title: o.hint,
                            }))}
                            value={selectedChartPreset}
                            disabled={chartGenerating}
                            onChange={(v) => {
                              setSelectedChartPreset(v as SmartChartPresetId);
                              setChartExtraMeasures('');
                            }}
                            renderThumb={(opt) => (
                              <span
                                title={
                                  opt.title ? `${opt.label} — ${opt.title}` : `Shape guide: ${opt.label}`
                                }
                              >
                                <ChartMicroPreview chartKind={selectedChartType} presetId={opt.value} />
                              </span>
                            )}
                            listboxLabel="Chart variant options"
                          />
                          <div className="db-chat-chart-inline-fields">
                            <div className="db-chat-chart-inline-field">
                              <label className="db-chat-chart-inline-label" htmlFor={`chart-col-x-${message.id}`}>
                                {axisUi.primaryLabel}
                              </label>
                              <input
                                id={`chart-col-x-${message.id}`}
                                className="db-chat-chart-inline-input"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder={axisUi.primaryPlaceholder}
                                value={chartColumnX}
                                disabled={chartGenerating}
                                onChange={(e) => setChartColumnX(e.target.value)}
                              />
                            </div>
                            <div className="db-chat-chart-inline-field">
                              <label className="db-chat-chart-inline-label" htmlFor={`chart-col-y-${message.id}`}>
                                {axisUi.secondaryLabel}
                              </label>
                              <input
                                id={`chart-col-y-${message.id}`}
                                className="db-chat-chart-inline-input"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder={axisUi.secondaryPlaceholder}
                                value={chartColumnY}
                                disabled={chartGenerating}
                                onChange={(e) => setChartColumnY(e.target.value)}
                              />
                            </div>
                          </div>
                          {needsExtraMeasures ? (
                            <div className="db-chat-chart-inline-field">
                              <label className="db-chat-chart-inline-label" htmlFor={`chart-extra-${message.id}`}>
                                Another X axis
                              </label>
                              <input
                                id={`chart-extra-${message.id}`}
                                className="db-chat-chart-inline-input"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder="e.g. qty_a, qty_b, revenue"
                                value={chartExtraMeasures}
                                disabled={chartGenerating}
                                onChange={(e) => setChartExtraMeasures(e.target.value)}
                              />
                            </div>
                          ) : null}

                          <label className="db-chat-chart-inline-checkbox">
                            <input
                              type="checkbox"
                              checked={drillEnabled}
                              disabled={chartGenerating}
                              onChange={(e) => setDrillEnabled(e.target.checked)}
                            />
                            Enable drill-down
                          </label>
                          {drillEnabled ? (
                            <div className="db-chat-chart-inline-drill">
                              {drillLevels.map((level, levelIdx) => (
                                <DrillLevelRow
                                  key={level.id}
                                  level={level}
                                  index={levelIdx}
                                  messageId={message.id}
                                  disabled={chartGenerating}
                                  onChange={(patch) =>
                                    setDrillLevels((prev) =>
                                      prev.map((l, i) => (i === levelIdx ? { ...l, ...patch } : l)),
                                    )
                                  }
                                  onRemove={
                                    drillLevels.length > 1
                                      ? () =>
                                          setDrillLevels((prev) => prev.filter((_, i) => i !== levelIdx))
                                      : undefined
                                  }
                                />
                              ))}
                              <div className="db-chat-chart-inline-drill-actions">
                                <button
                                  type="button"
                                  className="db-chat-chart-drill-add"
                                  disabled={chartGenerating || drillLevels.length >= 6}
                                  onClick={() =>
                                    setDrillLevels((prev) => [...prev, newDrillLevelInput()])
                                  }
                                >
                                  + Add next level drilldown
                                </button>
                                {drillLevels.length >= 6 ? (
                                  <span className="db-chat-chart-inline-hint">Max 6 levels.</span>
                                ) : null}
                              </div>
                              <p className="db-chat-chart-inline-hint">
                                Click any bar/slice/point in the generated chart to drill into the NEXT level
                                using the clicked value as a filter.
                              </p>
                            </div>
                          ) : null}

                          <div className="db-chat-chart-inline-actions">
                            <button
                              type="button"
                              className="db-chat-chart-inline-generate"
                              disabled={
                                chartGenerating ||
                                !pendingChartMessage?.promptForChart?.trim() ||
                                !chartFieldsReady
                              }
                              onClick={() => void runGenerateChart()}
                            >
                              {chartGenerating ? 'Generating…' : 'Generate'}
                            </button>
                            <button
                              type="button"
                              className="db-chat-chart-inline-cancel"
                              disabled={chartGenerating}
                              onClick={dismissInlineChartPicker}
                            >
                              Cancel
                            </button>
                          </div>
                          {chartError ? <div className="db-chat-chart-inline-error">{chartError}</div> : null}
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
            ))}
            {loading ? (
              <div className="db-chat-row assistant">
                <div className="db-chat-bubble">
                  <div className="db-chat-role">Assistant</div>
                  <div className="db-chat-content">Thinking...</div>
                </div>
              </div>
            ) : null}
            <div ref={messagesEndRef} />
          </div>

          <div className="db-chat-input-row">
            <textarea
              className="db-chart-assistant-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (canSend) void onAsk();
                }
              }}
              placeholder="Ask about weight, machines, customers, enquiries, batches..."
            />
            <button
              type="button"
              className="db-chart-assistant-submit"
              disabled={!canSend}
              onClick={() => void onAsk()}
            >
              {loading ? 'Sending...' : 'Send'}
            </button>
          </div>
          {error ? <div className="db-chart-assistant-error">{error}</div> : null}

          {chartOpen && chartResult ? (
            <div className="db-chart-modal" role="dialog" aria-labelledby={chartModalTitleId}>
              <button
                type="button"
                className="db-chart-modal-backdrop"
                aria-label="Close"
                onClick={closeChartModal}
              />
              <div className="db-chart-modal-card">
                <div className="db-chart-modal-head">
                  <div className="db-chart-modal-head-main">
                    <span className="db-chart-modal-eyebrow">Generated chart</span>
                    <h2 id={chartModalTitleId} className="db-chart-modal-chart-heading">
                      {chartModalHeading(chartResult)}
                    </h2>
                  </div>
                  <div className="db-chart-modal-head-toolbar">
                    <button
                      type="button"
                      className="db-chart-modal-save"
                      disabled={saveBusy || !chartResult.chartHtml}
                      onClick={() => void saveChartToDashboard()}
                    >
                      {saveBusy ? 'Saving…' : 'Save chart'}
                    </button>
                    <button type="button" className="db-chart-assistant-close" onClick={closeChartModal}>
                      ✕
                    </button>
                  </div>
                </div>
                {saveMsg ? <div className="db-chart-modal-save-msg-row">{saveMsg}</div> : null}
                {drillStack.length > 0 ? (
                  <div className="db-chart-drill-bar">
                    <button
                      type="button"
                      className="db-chart-drill-back-btn"
                      onClick={popDrillLevel}
                      aria-label="Back to previous chart"
                      disabled={drillBusy}
                    >
                      <span aria-hidden="true">←</span> Back
                    </button>
                    <span className="db-chart-drill-breadcrumb">
                      <span className="db-chart-drill-crumb">{chartModalHeading(chartResult)}</span>
                      {drillStack.map((step, i) => (
                        <span key={`crumb-${step.id}`} className="db-chart-drill-crumb">
                          <span aria-hidden="true">›</span> {step.parentValue}
                          {i === drillStack.length - 1 ? '' : ''}
                        </span>
                      ))}
                    </span>
                  </div>
                ) : null}
                {(() => {
                  const current =
                    drillStack.length > 0 ? drillStack[drillStack.length - 1]! : null;
                  const html = current ? current.html : chartResult.chartHtml;
                  const title = current ? current.title : chartModalHeading(chartResult);
                  if (!html) {
                    return (
                      <div className="db-chart-assistant-error">
                        No chart HTML was returned. Update and restart the smart_charts service so /generate-chart
                        includes chartHtml from the model.
                      </div>
                    );
                  }
                  return (
                    <iframe
                      key={current ? current.id : 'parent'}
                      className="db-chart-llm-html"
                      title={title}
                      srcDoc={html}
                      sandbox="allow-scripts allow-same-origin"
                    />
                  );
                })()}
                {drillBusy ? <div className="db-chart-drill-hint">Loading drill chart…</div> : null}
                {drillError ? <div className="db-chart-assistant-error">{drillError}</div> : null}
              </div>
            </div>
          ) : null}

          {tableMessage ? (
            <DataTableModal
              message={tableMessage}
              titleId={tableModalTitleId}
              onClose={closeTableModal}
            />
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Data table modal                                                    */
/* ------------------------------------------------------------------ */

/** Maximum rows rendered in the modal at once (the rest is paginated). */
const TABLE_PAGE_SIZE = 25;

/** Render a SQL cell value as a tooltip-friendly, copy-friendly string. */
function formatCellValue(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function DataTableModal({
  message,
  titleId,
  onClose,
}: {
  message: ChatMessage;
  titleId: string;
  onClose: () => void;
}) {
  const rows = message.previewData ?? [];
  const totalRows = message.rowCount ?? rows.length;
  /** Stable column order = union of all keys in the order they first appear. */
  const columns = useMemo(() => {
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          ordered.push(key);
        }
      }
    }
    return ordered;
  }, [rows]);

  const [page, setPage] = useState(0);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  /** Becomes true once the table has been persisted in this modal session — prevents duplicate saves. */
  const [saved, setSaved] = useState(false);

  const pageCount = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visibleRows = useMemo(
    () =>
      rows.slice(safePage * TABLE_PAGE_SIZE, safePage * TABLE_PAGE_SIZE + TABLE_PAGE_SIZE),
    [rows, safePage],
  );

  const heading =
    message.promptForChart && message.promptForChart.trim().length > 0
      ? message.promptForChart.trim()
      : 'Query results';

  const saveTableToDashboard = useCallback(async () => {
    if (saveBusy || saved) return;
    if (!message.sql?.trim()) {
      setSaveMsg('Cannot save: no SQL is attached to this answer.');
      return;
    }
    if (rows.length === 0) {
      setSaveMsg('Cannot save an empty result set.');
      return;
    }
    setSaveBusy(true);
    setSaveMsg(null);
    try {
      await dashboardSavedSmartTablesService.create({
        title: heading,
        sqlQuery: message.sql,
        rowCount: totalRows,
      });
      setSaveMsg('Saved. Open the Custom Dashboard to see this table with live data.');
      setSaved(true);
      window.dispatchEvent(new CustomEvent('dyeing-saved-tables-changed'));
    } catch (e: unknown) {
      const ax = e as {
        response?: { data?: { error?: { message?: string } | string; message?: string } };
        message?: string;
      };
      const d = ax.response?.data;
      const msg =
        (typeof d?.error === 'object' && d?.error?.message) ||
        (typeof d?.error === 'string' ? d.error : undefined) ||
        d?.message ||
        ax.message ||
        'Save failed.';
      setSaveMsg(msg);
    } finally {
      setSaveBusy(false);
    }
  }, [saveBusy, saved, message.sql, rows, heading, totalRows]);

  return (
    <div className="db-chart-modal" role="dialog" aria-labelledby={titleId}>
      <button
        type="button"
        className="db-chart-modal-backdrop"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="db-chart-modal-card db-table-modal-card">
        <div className="db-chart-modal-head">
          <div className="db-chart-modal-head-main">
            <span className="db-chart-modal-eyebrow">Data Insights</span>
            <h2 id={titleId} className="db-chart-modal-chart-heading">
              {heading}
            </h2>
          </div>
          <div className="db-chart-modal-head-toolbar">
            <button
              type="button"
              className="db-chart-modal-save"
              disabled={saveBusy || saved || rows.length === 0 || !message.sql?.trim()}
              onClick={() => void saveTableToDashboard()}
              title={
                !message.sql?.trim()
                  ? 'No SQL is attached to this answer.'
                  : rows.length === 0
                    ? 'Cannot save an empty result set.'
                    : saved
                      ? 'Already saved in this session.'
                      : 'Save this table to the Custom Dashboard'
              }
            >
              {saveBusy ? 'Saving…' : saved ? 'Saved' : 'Save table'}
            </button>
            <button type="button" className="db-chart-assistant-close" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>
        {saveMsg ? <div className="db-chart-modal-save-msg-row">{saveMsg}</div> : null}

        <div className="db-table-modal-scroll" role="region" aria-label="Query result table">
          {rows.length === 0 ? (
            <div className="db-table-modal-empty">
              No data is available for this answer. Try asking a more specific question.
            </div>
          ) : (
            <table className="db-table-modal-table">
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col}
                      scope="col"
                      className="db-table-modal-col"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row, idx) => {
                  const absoluteIdx = safePage * TABLE_PAGE_SIZE + idx;
                  return (
                    <tr key={absoluteIdx}>
                      {columns.map((col) => {
                        const raw = row[col];
                        const text = formatCellValue(raw);
                        const isNull = raw == null || raw === '';
                        return (
                          <td
                            key={col}
                            className={`db-table-modal-cell${isNull ? ' db-table-modal-cell-null' : ''}`}
                          >
                            {isNull ? <span className="db-table-modal-null">—</span> : text}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {rows.length > TABLE_PAGE_SIZE ? (
          <div className="db-table-modal-pagination">
            <button
              type="button"
              className="db-table-modal-page-btn"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
            >
              ← Prev
            </button>
            <span className="db-table-modal-page-info">
              Page {safePage + 1} of {pageCount}
            </span>
            <button
              type="button"
              className="db-table-modal-page-btn"
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              disabled={safePage >= pageCount - 1}
            >
              Next →
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

type DrillLevelRowProps = {
  level: DrillLevelInput;
  index: number;
  messageId: string;
  disabled: boolean;
  onChange: (patch: Partial<DrillLevelInput>) => void;
  onRemove?: () => void;
};

function DrillLevelRow({ level, index, messageId, disabled, onChange, onRemove }: DrillLevelRowProps) {
  const axis = chartAxisFieldCopy(level.chartType);
  const idPrefix = `drill-${index}-${messageId}`;
  return (
    <div className="db-chat-chart-drill-level">
      <div className="db-chat-chart-drill-level-head">
        <span className="db-chat-chart-drill-level-title">Drill level {index + 1}</span>
        {onRemove ? (
          <button
            type="button"
            className="db-chat-chart-drill-level-remove"
            disabled={disabled}
            onClick={onRemove}
            aria-label={`Remove drill level ${index + 1}`}
          >
            ✕
          </button>
        ) : null}
      </div>
      <label className="db-chat-chart-inline-label" htmlFor={`${idPrefix}-type`}>
        Drill chart family
      </label>
      <ChartInlinePickerSelect<SmartChartType>
        id={`${idPrefix}-type`}
        options={SMART_CHART_TYPE_OPTIONS}
        value={level.chartType}
        disabled={disabled}
        onChange={(v) => onChange({ chartType: v, chartPreset: '' })}
        renderThumb={(o) => (
          <span title={`Shape guide: ${o.label}`}>
            <ChartMicroPreview chartKind={o.value} presetId="" />
          </span>
        )}
        listboxLabel="Drill chart family options"
      />
      <label className="db-chat-chart-inline-label" htmlFor={`${idPrefix}-preset`}>
        Drill variant
      </label>
      <ChartInlinePickerSelect<string>
        id={`${idPrefix}-preset`}
        options={presetsForChartKind(level.chartType).map((o) => ({
          value: o.id,
          label: o.label,
          title: o.hint,
        }))}
        value={level.chartPreset}
        disabled={disabled}
        onChange={(v) => onChange({ chartPreset: v as SmartChartPresetId })}
        renderThumb={(opt) => (
          <span title={opt.title ? `${opt.label} — ${opt.title}` : `Shape guide: ${opt.label}`}>
            <ChartMicroPreview chartKind={level.chartType} presetId={opt.value} />
          </span>
        )}
        listboxLabel="Drill chart variant options"
      />
      <div className="db-chat-chart-inline-fields">
        <div className="db-chat-chart-inline-field">
          <label className="db-chat-chart-inline-label" htmlFor={`${idPrefix}-x`}>
            {axis.primaryLabel}
          </label>
          <input
            id={`${idPrefix}-x`}
            className="db-chat-chart-inline-input"
            autoComplete="off"
            spellCheck={false}
            placeholder={axis.primaryPlaceholder}
            value={level.columnX}
            disabled={disabled}
            onChange={(e) => onChange({ columnX: e.target.value })}
          />
        </div>
        <div className="db-chat-chart-inline-field">
          <label className="db-chat-chart-inline-label" htmlFor={`${idPrefix}-y`}>
            {axis.secondaryLabel}
          </label>
          <input
            id={`${idPrefix}-y`}
            className="db-chat-chart-inline-input"
            autoComplete="off"
            spellCheck={false}
            placeholder={axis.secondaryPlaceholder}
            value={level.columnY}
            disabled={disabled}
            onChange={(e) => onChange({ columnY: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
