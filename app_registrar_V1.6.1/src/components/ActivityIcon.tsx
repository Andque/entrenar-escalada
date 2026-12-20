import React from 'react';
import { AppIcon } from './AppIcon';
import {
  AlpinismIcon,
  AndarIcon,
  ArtificialIcon,
  BicicletaIcon,
  BoulderIcon,
  ClasicaIcon,
  ClimbingIcon,
  DryToolingIcon,
  EsquiAlpinoIcon,
  HieloIcon,
  MixtoIcon,
  MultilargoIcon,
  PsicoblocIcon,
  OtherIcon,
  SkiTouringIcon
} from './activity-icons';
import { normalizeActivityType } from '../utils/activityUtils';
import { useActivities } from '../contexts/ActivitiesContext';

interface ActivityIconProps {
  type: string;
  size?: string | number;
  className?: string;
  style?: React.CSSProperties;
  customTypes?: { id: string; name: string; color?: string; icon?: string }[];
}

export const ActivityIcon: React.FC<ActivityIconProps> = ({ type, size = '24px', className, style, customTypes: propCustomTypes }) => {
  let customTypesList = propCustomTypes || [];

  if (!propCustomTypes) {
    try {
      const context = useActivities();
      if (context?.settings?.customTypes) {
        customTypesList = context.settings.customTypes;
      }
    } catch {
      // outside ActivitiesProvider context
    }
  }

  const customMatch = customTypesList.find(ct => (ct.name || '').toLowerCase() === (type || '').toLowerCase());
  const iconProps = { size, className, style };

  if (customMatch?.icon) {
    const iconKey = customMatch.icon;
    switch (iconKey) {
      case 'Alpinismo': return <AlpinismIcon {...iconProps} />;
      case 'Andar': return <AndarIcon {...iconProps} />;
      case 'Artificial': return <ArtificialIcon {...iconProps} />;
      case 'Bicicleta': return <BicicletaIcon {...iconProps} />;
      case 'Bloque': return <BoulderIcon {...iconProps} />;
      case 'Clásica': return <ClasicaIcon {...iconProps} />;
      case 'Deportiva': return <ClimbingIcon {...iconProps} />;
      case 'Dry tooling': return <DryToolingIcon {...iconProps} />;
      case 'Esquí alpino': return <EsquiAlpinoIcon {...iconProps} />;
      case 'Esquí de travesía': return <SkiTouringIcon {...iconProps} />;
      case 'Hielo': return <HieloIcon {...iconProps} />;
      case 'Mixto': return <MixtoIcon {...iconProps} />;
      case 'Multilargo': return <MultilargoIcon {...iconProps} />;
      case 'Psicobloc': return <PsicoblocIcon {...iconProps} />;
      case 'Other': return <OtherIcon {...iconProps} />;
      default: {
        let symbol = iconKey;
        if (symbol === 'kayak') symbol = 'kayaking';
        if (symbol === 'photoroom') symbol = 'photo_camera';
        return (
          <AppIcon
            name={symbol}
            size={size}
            className={className}
            style={style}
          />
        );
      }
    }
  }

  const normType = normalizeActivityType(type, customTypesList);

  switch (normType) {
    case 'Alpinismo': return <AlpinismIcon {...iconProps} />;
    case 'Andar': return <AndarIcon {...iconProps} />;
    case 'Artificial': return <ArtificialIcon {...iconProps} />;
    case 'Bicicleta': return <BicicletaIcon {...iconProps} />;
    case 'Bloque': return <BoulderIcon {...iconProps} />;
    case 'Clásica': return <ClasicaIcon {...iconProps} />;
    case 'Deportiva': return <ClimbingIcon {...iconProps} />;
    case 'Dry tooling': return <DryToolingIcon {...iconProps} />;
    case 'Esquí alpino': return <EsquiAlpinoIcon {...iconProps} />;
    case 'Esquí de travesía': return <SkiTouringIcon {...iconProps} />;
    case 'Hielo': return <HieloIcon {...iconProps} />;
    case 'Mixto': return <MixtoIcon {...iconProps} />;
    case 'Multilargo': return <MultilargoIcon {...iconProps} />;
    case 'Psicobloc': return <PsicoblocIcon {...iconProps} />;
    case 'Other':
    case 'Otro':
    default:
      return <OtherIcon {...iconProps} />;
  }
};
