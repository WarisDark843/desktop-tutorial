import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../theme/tokens';

export type IconName = 'home' | 'explore' | 'markets' | 'saved' | 'profile' | 'search' | 'camera' | 'link' | 'bell' | 'heart' | 'heartFill'
  | 'chevron' | 'back' | 'close' | 'filter' | 'info' | 'warn' | 'check' | 'external' | 'globe' | 'trend' | 'pause' | 'play' | 'trash' | 'edit' | 'offline' | 'lock' | 'spark';

export function Icon({ name, size = 22, color = colors.text, strokeWidth = 1.8 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const body = (() => {
    switch (name) {
      case 'home': return <><Path d="M3 11l9-7 9 7" {...p} /><Path d="M5 10v10h14V10" {...p} /><Path d="M10 20v-6h4v6" {...p} /></>;
      case 'explore': return <><Circle cx={12} cy={12} r={9} {...p} /><Path d="M15.5 8.5l-2 5-5 2 2-5z" {...p} /></>;
      case 'markets': return <><Path d="M4 19V5" {...p} /><Path d="M4 19h16" {...p} /><Path d="M7 15l4-4 3 3 5-6" {...p} /></>;
      case 'saved': return <Path d="M6 3h12v18l-6-4-6 4z" {...p} />;
      case 'profile': return <><Circle cx={12} cy={8} r={4} {...p} /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...p} /></>;
      case 'search': return <><Circle cx={11} cy={11} r={7} {...p} /><Path d="M20 20l-4-4" {...p} /></>;
      case 'camera': return <><Rect x={3} y={7} width={18} height={13} rx={3} {...p} /><Path d="M8 7l2-3h4l2 3" {...p} /><Circle cx={12} cy={13.5} r={3.5} {...p} /></>;
      case 'link': return <><Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" {...p} /><Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...p} /></>;
      case 'bell': return <><Path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z" {...p} /><Path d="M10 21h4" {...p} /></>;
      case 'heart': return <Path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" {...p} />;
      case 'heartFill': return <Path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" {...p} fill={color} />;
      case 'chevron': return <Path d="M9 6l6 6-6 6" {...p} />;
      case 'back': return <Path d="M15 6l-6 6 6 6" {...p} />;
      case 'close': return <><Path d="M6 6l12 12" {...p} /><Path d="M18 6L6 18" {...p} /></>;
      case 'filter': return <><Path d="M4 6h16" {...p} /><Path d="M7 12h10" {...p} /><Path d="M10 18h4" {...p} /></>;
      case 'info': return <><Circle cx={12} cy={12} r={9} {...p} /><Path d="M12 11v6" {...p} /><Path d="M12 7.5v.5" {...p} /></>;
      case 'warn': return <><Path d="M12 4l9 16H3z" {...p} /><Path d="M12 10v4" {...p} /><Path d="M12 17v.5" {...p} /></>;
      case 'check': return <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} />;
      case 'external': return <><Path d="M14 4h6v6" {...p} /><Path d="M20 4l-9 9" {...p} /><Path d="M18 14v6H4V6h6" {...p} /></>;
      case 'globe': return <><Circle cx={12} cy={12} r={9} {...p} /><Path d="M3 12h18" {...p} /><Path d="M12 3c3 3 3 15 0 18c-3-3-3-15 0-18z" {...p} /></>;
      case 'trend': return <><Path d="M3 17l6-6 4 4 8-8" {...p} /><Path d="M15 7h6v6" {...p} /></>;
      case 'pause': return <><Path d="M9 5v14" {...p} /><Path d="M15 5v14" {...p} /></>;
      case 'play': return <Path d="M7 5l12 7-12 7z" {...p} />;
      case 'trash': return <><Path d="M4 7h16" {...p} /><Path d="M9 7V4h6v3" {...p} /><Path d="M6 7l1 13h10l1-13" {...p} /></>;
      case 'edit': return <><Path d="M4 20h4L19 9l-4-4L4 16z" {...p} /></>;
      case 'offline': return <><Path d="M2 8a15 15 0 0 1 20 0" {...p} /><Path d="M5 12a10 10 0 0 1 14 0" {...p} /><Path d="M3 3l18 18" {...p} /></>;
      case 'lock': return <><Rect x={5} y={11} width={14} height={9} rx={2} {...p} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" {...p} /></>;
      case 'spark': return <Path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" {...p} />;
    }
  })();
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">{body}</Svg>;
}
