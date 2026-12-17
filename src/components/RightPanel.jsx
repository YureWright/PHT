import React from 'react';
import Icon from '../icons.jsx';
import CodeTab from './CodeTab.jsx';
import Inspector from './Inspector.jsx';
import AnimationPanel from './AnimationPanel.jsx';

const TABS = [
  ['code', 'code', '代码'],
  ['props', 'sliders', '属性'],
  ['anim', 'zap', '动画'],
];

export default function RightPanel({
  slide, tab, onTabChange, selectedInfo, selectedPids,
  onApplyHtml, onUpdateSlideFields, onUpdateAnimations, onPreviewAnimation, onSelectTarget, onInsertElement,
}) {
  const animCount = (slide?.animations || []).length;
  return (
    <aside className="right-panel">
      <div className="right-tabs" role="tablist">
        {TABS.map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`right-tab ${tab === id ? 'active' : ''}`}
            onClick={() => onTabChange(id)}
          >
            <Icon name={icon} size={14} />
            <span>{label}</span>
            {id === 'anim' && animCount > 0 && <em className="tab-badge">{animCount}</em>}
            {id === 'props' && selectedPids.length > 0 && <em className="tab-dot" />}
          </button>
        ))}
      </div>
      <div className="right-body">
        {tab === 'code' && <CodeTab slide={slide} onApplyHtml={onApplyHtml} />}
        {tab === 'props' && (
          <Inspector
            slide={slide}
            selectedInfo={selectedInfo}
            selectedPids={selectedPids}
            onApplyHtml={onApplyHtml}
            onUpdateSlideFields={onUpdateSlideFields}
            onInsertElement={onInsertElement}
          />
        )}
        {tab === 'anim' && (
          <AnimationPanel
            slide={slide}
            onUpdateAnimations={onUpdateAnimations}
            onPreviewAnimation={onPreviewAnimation}
            onSelectTarget={onSelectTarget}
          />
        )}
      </div>
    </aside>
  );
}