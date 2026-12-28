// Назначение файла: Инженерная гексагональная эмблема цифрового двойника энергоблока ВВЭР-1200 (лазурный/голубой стиль).
import React from 'react';

export default function ReactorLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 38 38"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="vverBrandBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#142d46" />
          <stop offset="100%" stopColor="#050d1b" />
        </linearGradient>
        <linearGradient id="vverBrandStroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#49dfdf" />
          <stop offset="55%" stopColor="#38c8ff" />
          <stop offset="100%" stopColor="#258bff" />
        </linearGradient>
      </defs>
      {/* Внешний гексагональный контур корпуса реактора */}
      <polygon
        points="19,2 33.7,10.5 33.7,27.5 19,36 4.3,27.5 4.3,10.5"
        fill="url(#vverBrandBg)"
        stroke="url(#vverBrandStroke)"
        strokeWidth="1.7"
      />
      {/* Внутренняя решётка активной зоны */}
      <polygon
        points="19,8.5 28.2,13.8 28.2,24.2 19,29.5 9.8,24.2 9.8,13.8"
        fill="rgba(56, 200, 255, 0.1)"
        stroke="#38c8ff"
        strokeWidth="1.15"
        strokeDasharray="3 2"
      />
      {/* 6 радиальных петель и центральный кластер ТВС */}
      <circle cx="19" cy="19" r="3.4" fill="#49dfdf" />
      <circle cx="19" cy="11.8" r="1.4" fill="#38c8ff" />
      <circle cx="25.2" cy="15.4" r="1.4" fill="#258bff" />
      <circle cx="25.2" cy="22.6" r="1.4" fill="#38c8ff" />
      <circle cx="19" cy="26.2" r="1.4" fill="#258bff" />
      <circle cx="12.8" cy="22.6" r="1.4" fill="#38c8ff" />
      <circle cx="12.8" cy="15.4" r="1.4" fill="#258bff" />
    </svg>
  );
}
