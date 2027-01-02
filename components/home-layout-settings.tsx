"use client";

import { useEffect, useState } from "react";
import { LayoutDashboard } from "lucide-react";
import {
  DEFAULT_HOME_ORDER, HOME_WIDGET_LABELS, readHomeLayout, saveHomeLayout,
  type HomeLayout,
} from "@/lib/home-layout";

/**
 * Settings → Home layout. Reads/writes the same `prysm-home-layout`
 * localStorage state the Overview renders from (see lib/home-layout.ts).
 */
export function HomeLayoutSettings() {
  const [layout, setLayout] = useState<HomeLayout>({ order: [...DEFAULT_HOME_ORDER], hidden: [] });
  const [saved, setSaved] = useState(false);
  const [sidebar, setSidebar] = useState<"icons" | "labels">("icons");

  useEffect(() => {
    setLayout(readHomeLayout());
    try {
      setSidebar(localStorage.getItem("prysm-sidebar-mode") === "labels" ? "labels" : "icons");
    } catch { /* icons only, as before */ }
  }, []);

  const updateSidebar = (mode: "icons" | "labels") => {
    setSidebar(mode);
    try { localStorage.setItem("prysm-sidebar-mode", mode); } catch { /* still apply now */ }
    document.documentElement.dataset.sidebar = mode;
    setSaved(true);
  };

  const update = (next: HomeLayout) => {
    setLayout(next);
    saveHomeLayout(next);
    setSaved(true);
  };
  const toggleWidget = (id: string) => update({
    ...layout,
    hidden: layout.hidden.includes(id)
      ? layout.hidden.filter((x) => x !== id)
      : [...layout.hidden, id],
  });
  const moveWidget = (id: string, dir: -1 | 1) => {
    const index = layout.order.indexOf(id);
    const next = index + dir;
    if (index < 0 || next < 0 || next >= layout.order.length) return;
    const order = [...layout.order];
    [order[index], order[next]] = [order[next], order[index]];
    update({ ...layout, order });
  };

  return (
    <section className="settings-card home-layout-settings">
      <div className="settings-payment-title">
        <div className="settings-icon"><LayoutDashboard size={18} /></div>
        <div>
          <b>Home layout</b>
          <p>Customize home — show, hide and reorder the Overview widgets. Changes apply when you go back to the workspace.</p>
        </div>
      </div>
      <div className="sidebar-mode-row">
        <b>Sidebar</b>
        <div className="sidebar-mode-options" role="group" aria-label="Sidebar style">
          <button type="button" className={sidebar === "icons" ? "selected" : ""}
            aria-pressed={sidebar === "icons"} onClick={() => updateSidebar("icons")}>
            Icons only
          </button>
          <button type="button" className={sidebar === "labels" ? "selected" : ""}
            aria-pressed={sidebar === "labels"} onClick={() => updateSidebar("labels")}>
            Labels always
          </button>
        </div>
      </div>
      <div className="home-layout-rows">
        {layout.order.map((id, index) => (
          <div className="customize-row" key={id}>
            <label>
              <input
                type="checkbox"
                checked={!layout.hidden.includes(id)}
                onChange={() => toggleWidget(id)}
              />
              {HOME_WIDGET_LABELS[id]}
            </label>
            <span>
              <button
                type="button" aria-label={`Move ${HOME_WIDGET_LABELS[id]} up`}
                disabled={index === 0} onClick={() => moveWidget(id, -1)}
              >↑</button>
              <button
                type="button" aria-label={`Move ${HOME_WIDGET_LABELS[id]} down`}
                disabled={index === layout.order.length - 1} onClick={() => moveWidget(id, 1)}
              >↓</button>
            </span>
          </div>
        ))}
      </div>
      <div className="home-layout-actions">
        <button
          className="outline-button" type="button"
          onClick={() => update({ order: [...DEFAULT_HOME_ORDER], hidden: [] })}
        >
          Reset to morning layout
        </button>
        {saved && <small role="status">Saved on this device.</small>}
      </div>
    </section>
  );
}
