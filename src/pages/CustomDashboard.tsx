import { useState } from 'react';
import { BarChart3, MessageSquare, Sparkles, Table as TableIcon } from 'lucide-react';
import Header from '@/components/Header';
import DashboardSavedCharts from '@/components/dashboard/DashboardSavedCharts';
import DashboardSavedTables from '@/components/dashboard/DashboardSavedTables';
import DyeingDashboardChartAssistant from '@/components/dashboard/DyeingDashboardChartAssistant';
import './custom-dashboard.css';

type CustomDashboardTab = 'charts' | 'tables';

/**
 * Dedicated home for user-built smart charts and tables.
 *
 * The page exposes two tabs (Charts / Table) that share the same row as each section's
 * Rearrange / Refresh-live-data toolbar. Both subsections share the chat assistant FAB
 * so the workflow (ask → generate → save → see it appear) stays in one place.
 */
export default function CustomDashboard() {
  const [activeTab, setActiveTab] = useState<CustomDashboardTab>('charts');

  /*
   * The tab strip is rendered as the section's `headerLeading` slot rather than as its
   * own row above the section. Keeping it as a single, reusable node means it shows up
   * inline with "Rearrange" / "Refresh live data" on whichever section is active.
   */
  const tabStrip = (
    <div
      className="custom-dashboard-tabs"
      role="tablist"
      aria-label="Custom dashboard sections"
    >
      <button
        type="button"
        role="tab"
        id="custom-dashboard-tab-charts"
        aria-selected={activeTab === 'charts'}
        aria-controls="custom-dashboard-panel-charts"
        tabIndex={activeTab === 'charts' ? 0 : -1}
        className={`custom-dashboard-tab${activeTab === 'charts' ? ' custom-dashboard-tab--active' : ''}`}
        onClick={() => setActiveTab('charts')}
      >
        <BarChart3 size={15} strokeWidth={2} aria-hidden />
        <span>Charts</span>
      </button>
      <button
        type="button"
        role="tab"
        id="custom-dashboard-tab-tables"
        aria-selected={activeTab === 'tables'}
        aria-controls="custom-dashboard-panel-tables"
        tabIndex={activeTab === 'tables' ? 0 : -1}
        className={`custom-dashboard-tab${activeTab === 'tables' ? ' custom-dashboard-tab--active' : ''}`}
        onClick={() => setActiveTab('tables')}
      >
        <TableIcon size={15} strokeWidth={2} aria-hidden />
        <span>Table</span>
      </button>
    </div>
  );

  return (
    <div className="w-full pb-6">
      <Header
        title=""
        breadcrumbs={[{ label: 'Factory' }, { label: 'Custom Dashboard', active: true }]}
        showSearch={false}
      />
      <div className="page-content custom-dashboard-page">
        {activeTab === 'charts' ? (
          <div
            id="custom-dashboard-panel-charts"
            role="tabpanel"
            aria-labelledby="custom-dashboard-tab-charts"
          >
            <DashboardSavedCharts
              headerLeading={tabStrip}
              emptyState={
                <div className="custom-dashboard-empty">
                  <div className="custom-dashboard-empty-icon" aria-hidden>
                    <Sparkles size={28} strokeWidth={1.8} />
                  </div>
                  <h2 className="custom-dashboard-empty-title">No saved charts yet</h2>
                  <p className="custom-dashboard-empty-body">
                    Open the chat assistant from the bottom-right of this page, ask a
                    question about your data, then click <strong>Generate chart</strong>{' '}
                    followed by <strong>Save chart</strong>. Saved charts will appear
                    here automatically with live data and drill-down support.
                  </p>
                  <div className="custom-dashboard-empty-hint">
                    <MessageSquare size={14} strokeWidth={2} aria-hidden />
                    <span>Look for the chat bubble in the bottom-right corner.</span>
                  </div>
                </div>
              }
            />
          </div>
        ) : (
          <div
            id="custom-dashboard-panel-tables"
            role="tabpanel"
            aria-labelledby="custom-dashboard-tab-tables"
          >
            <DashboardSavedTables
              headerLeading={tabStrip}
              emptyState={
                <div className="custom-dashboard-empty">
                  <div className="custom-dashboard-empty-icon" aria-hidden>
                    <TableIcon size={28} strokeWidth={1.8} />
                  </div>
                  <h2 className="custom-dashboard-empty-title">No saved tables yet</h2>
                  <p className="custom-dashboard-empty-body">
                    Open the chat assistant, ask a question about your data, then click{' '}
                    <strong>Generate table</strong> followed by <strong>Save table</strong>.
                    Saved tables will appear here with live data on every reload.
                  </p>
                  <div className="custom-dashboard-empty-hint">
                    <MessageSquare size={14} strokeWidth={2} aria-hidden />
                    <span>Look for the chat bubble in the bottom-right corner.</span>
                  </div>
                </div>
              }
            />
          </div>
        )}
      </div>

      {/*
       * The assistant is a fixed FAB; rendering it here lets the user create new charts
       * or tables directly from this page so the workflow (ask → generate → save → see it
       * appear) stays in one place.
       */}
      <DyeingDashboardChartAssistant />
    </div>
  );
}
