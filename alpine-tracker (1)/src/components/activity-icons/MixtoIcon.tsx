import React from 'react';
interface MixtoIconProps {
  className?: string;
  style?: React.CSSProperties;
  size?: number | string;
  strokeWidth?: number | string;
}

export const MixtoIcon: React.FC<MixtoIconProps> = ({ strokeWidth = 1, className = '', size, style, ...props }) => {
  const customStyle: React.CSSProperties = {
    display: 'inline-block',
    verticalAlign: 'middle',
    fill: 'currentColor',
    ...(size ? { width: size, height: size } : {}),
    ...style
  };
  
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 -960 960 960" 
      className={className} 
      style={customStyle}
      {...(props as any)}
    >
      <path d="M480-118 120-398l66-50 294 228 294-228 66 50-360 280Zm0-202L120-600l360-280 360 280-360 280Zm0-280Zm0 178 230-178-230-178-230 178 230 178Z"/>
    </svg>
  );
};

export default MixtoIcon;