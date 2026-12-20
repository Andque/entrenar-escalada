import React from 'react';
interface MultilargoIconProps {
  className?: string;
  style?: React.CSSProperties;
  size?: number | string;
  strokeWidth?: number | string;
}

export const MultilargoIcon: React.FC<MultilargoIconProps> = ({ strokeWidth = 1, className = '', size, style, ...props }) => {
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
      <path d="m40-240 240-320 180 240h300L560-586 460-454l-50-66 150-200 360 480H40Zm521-80Zm-361 0h160l-80-107-80 107Zm0 0h160-160Z"/>
    </svg>
  );
};

export default MultilargoIcon;