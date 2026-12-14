"use client";

import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Link from 'next/link';

import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const albumIcon = L.divIcon({
  className: 'album-map-marker',
  html: `
    <div style="
      width: 16px;
      height: 16px;
      background-color: #E16B8C;
      border: 3px solid #ffffff;
      border-radius: 50%;
      box-shadow: 0 2px 6px rgba(0,0,0,0.25);
    "></div>
  `,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
  popupAnchor: [0, -10],
});

const postIcon = L.divIcon({
  className: 'post-map-marker',
  html: `
    <div style="
      width: 14px;
      height: 14px;
      background-color: #C45573;
      border: 3px solid #ffffff;
      border-radius: 4px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.25);
    "></div>
  `,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
  popupAnchor: [0, -9],
});

L.Marker.prototype.options.icon = DefaultIcon;

type MarkerEntry = {
  marker: any;
  el: HTMLElement;
};

function FocusPopupMarker({
  position,
  icon,
  href,
  index,
  markersRef,
  defaultOpen = false,
  children,
}: {
  position: number[];
  icon: any;
  href: string;
  index: number;
  markersRef: { current: Array<MarkerEntry | null> };
  defaultOpen?: boolean;
  children?: React.ReactNode;
}) {
  const markerRef = useRef<any>(null);
  const map = useMap();

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;

    let attachedEl: HTMLElement | undefined;
    let hasOpenedDefault = false;

    const handleFocus = (e: FocusEvent) => {
      const el = e.currentTarget as HTMLElement;
      if (el.matches(':focus-visible')) {
        marker.openPopup();
      }
    };

    const handleBlur = (e: FocusEvent) => {
      const nextTarget = e.relatedTarget as Node | null;
      const popupEl = marker.getPopup()?.getElement();
      if (nextTarget && !popupEl?.contains(nextTarget)) {
        marker.closePopup();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const items = markersRef.current.filter(
          (item): item is MarkerEntry => item != null
        );
        const currentIdx = items.findIndex((item) => item.marker === marker);
        if (currentIdx === -1) return;
        const nextIdx = e.shiftKey
          ? (currentIdx - 1 + items.length) % items.length
          : (currentIdx + 1) % items.length;
        const next = items[nextIdx];
        e.preventDefault();
        next.el.focus({ preventScroll: true });
        next.marker.openPopup();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        marker.closePopup();
        map.getContainer().focus({ preventScroll: true });
        return;
      }

      if (e.key === 'Enter' && !e.isComposing && marker.isPopupOpen()) {
        e.preventDefault();
        e.stopPropagation();
        window.location.href = href;
      }
    };

    const detach = () => {
      if (markersRef.current[index]?.marker === marker) {
        markersRef.current[index] = null;
      }
      if (!attachedEl) return;
      attachedEl.removeEventListener('focus', handleFocus);
      attachedEl.removeEventListener('blur', handleBlur);
      attachedEl.removeEventListener('keydown', handleKeyDown);
      attachedEl = undefined;
    };

    const attach = () => {
      detach();
      const el: HTMLElement | undefined = marker.getElement();
      if (!el) return;
      attachedEl = el;
      markersRef.current[index] = { marker, el };
      el.addEventListener('focus', handleFocus);
      el.addEventListener('blur', handleBlur);
      el.addEventListener('keydown', handleKeyDown);
      if (defaultOpen && !hasOpenedDefault) {
        hasOpenedDefault = true;
        marker.openPopup();
        el.focus({ preventScroll: true });
      }
    };

    attach();
    marker.on('add', attach);
    marker.on('remove', detach);

    return () => {
      marker.off('add', attach);
      marker.off('remove', detach);
      detach();
    };
  }, [defaultOpen, href, index, map, markersRef]);

  return React.createElement(
    Marker as any,
    { ref: markerRef, position, icon },
    children
  );
}

export default function JourneyMap({ 
  albums = [], 
  posts = [], 
  lang = 'zh' 
}: { 
  albums: any[], 
  posts: any[], 
  lang?: 'zh' | 'en' 
}) {
  const [isMounted, setIsMounted] = useState(false);
  const markersRef = useRef<Array<MarkerEntry | null>>([]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return <div className="w-full h-[75vh] bg-gray-50 animate-pulse rounded-2xl" />;
  }

  const parseCoords = (locStr: string) => {
    if (!locStr || typeof locStr !== 'string' || !locStr.includes(',')) return null;
    const parts = locStr.split(',');
    console.log("split to", parts);
    if (parts.length < 2) return null;
    const lat = parseFloat(parts[0].trim());
    const lng = parseFloat(parts[1].trim());
    if (isNaN(lat) || isNaN(lng)) return null;
    return { lat, lng };
  };

  const validAlbums = albums
    .map(item => ({ ...item, coords: parseCoords(item.location) }))
    .filter(item => item.coords !== null);
  const validPosts = posts
    .map(item => ({ ...item, coords: parseCoords(item.location) }))
    .filter(item => item.coords !== null);

  const allItems = [...validAlbums, ...validPosts];
  const defaultCenter = [59.326, 18.056];
  const defaultZoom = 5
  const centerLatLng = L.latLng(defaultCenter[0], defaultCenter[1]);
  const defaultItem = allItems.reduce<any>((closest, item) => {
    if (!closest) return item;
    const itemDist = L.latLng(item.coords.lat, item.coords.lng).distanceTo(centerLatLng);
    const closestDist = L.latLng(closest.coords.lat, closest.coords.lng).distanceTo(centerLatLng);
    return itemDist < closestDist ? item : closest;
  }, null);

  return (
    <div className="w-full h-[75vh] rounded-2xl overflow-hidden border border-gray-100 bg-white">
      {/* 強制轉型成 any 避開型別衝突 */}
      {React.createElement(
        MapContainer as any,
        {
          center: defaultCenter as [number, number],
          zoom: defaultZoom,
          scrollWheelZoom: false,
          style: { width: '100%', height: '100%' },
        },
        [
          React.createElement(TileLayer as any, {
            key: 'tile-layer',
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
          }),
          ...validAlbums.map((album, idx) => {
            const url = lang === 'zh' ? `/gallery/${album.slug}` : `/en/gallery/${album.slug}`;
            return React.createElement(
              FocusPopupMarker,
              {
                key: `album-${album.id || album.slug || idx}`,
                position: [album.coords.lat, album.coords.lng],
                icon: albumIcon,
                href: url,
                index: idx,
                markersRef,
                defaultOpen: album === defaultItem,
              },
              React.createElement(
                Popup,
                null,
                React.createElement(
                  'div',
                  { 
                    className: 'w-52 p-3 bg-white/90 backdrop-blur-md rounded-xl shadow-xl border border-white/60 cursor-pointer group relative',
                    onClick: () => {
                      window.location.href = url;
                    }
                  },
                  [
                    album.coverUrl && React.createElement('div', {
                      key: 'img-wrapper',
                      className: 'w-full h-32 overflow-hidden rounded-lg mb-3 bg-gray-100 relative',
                    }, [
                      React.createElement('img', {
                        key: 'img',
                        src: album.coverUrl,
                        alt: lang === 'zh' ? album.titleZH : album.titleEN,
                        className: 'w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out',
                      })
                    ]),
                    React.createElement('p', {
                      key: 'title',
                      className: 'text-xs font-semibold text-gray-900 line-clamp-2 mb-1 group-hover:text-brand-pink-main transition-colors',
                    }, lang === 'zh' ? album.titleZH : album.titleEN),
                    
                    album.date && React.createElement('p', {
                      key: 'date',
                      className: 'text-[11px] text-gray-400 mb-2',
                    }, album.date.slice(0, 7)),
                  ]
                )
              )
            );
          }),
          ...validPosts.map((post, idx) => {
            const url = lang === 'zh' ? `/${post.slug}` : `/en/${post.slug}`;
            return React.createElement(
              FocusPopupMarker,
              {
                key: `post-${post.id || post.slug || idx}`,
                position: [post.coords.lat, post.coords.lng],
                icon: postIcon,
                href: url,
                index: validAlbums.length + idx,
                markersRef,
                defaultOpen: post === defaultItem,
              },
              React.createElement(
                Popup,
                null,
                React.createElement(
                  'div',
                  { 
                    className: 'w-52 p-3 bg-white rounded-xl shadow-xl border border-gray-100 cursor-pointer group relative',
                    onClick: () => {
                      window.location.href = url;
                    }
                  },
                  [
                    post.coverUrl && React.createElement('div', {
                      key: 'img-wrapper',
                      className: 'w-full h-32 overflow-hidden rounded-lg mb-3 bg-gray-100 relative',
                    }, [
                      React.createElement('img', {
                        key: 'img',
                        src: post.coverUrl,
                        alt: post.title,
                        className: 'w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out',
                      })
                    ]),
                    React.createElement('p', {
                      key: 'title',
                      className: 'text-xs font-semibold text-gray-900 line-clamp-1 mb-1 group-hover:text-brand-pink-main transition-colors',
                    }, post.title),
                    
                    post.date && React.createElement('p', {
                      key: 'date',
                      className: 'text-[11px] text-gray-400 mb-2',
                    }, post.date),
                  ]
                )
              )
            );
          }),
        ]
      )}
    </div>
  );
}