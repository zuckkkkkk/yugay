'use client';
import { useEffect } from 'react';
// Il gioco gira nel browser e usa localStorage e l'audio: si carica dopo che la pagina è montata.
export default function GameClient() {
  useEffect(() => { import('../src/client/app.js'); }, []);
  return null;
}
