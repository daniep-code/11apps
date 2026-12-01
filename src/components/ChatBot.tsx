import React, { useState, useEffect, useRef } from 'react';
import { 
  Bot, 
  X, 
  Send, 
  Trash2, 
  Sparkles, 
  Loader2, 
  Minimize2, 
  Maximize2,
  ChevronDown
} from 'lucide-react';
import { Project } from '../types';
import { chatWithAssistantApi } from '../lib/gemini';
import { ElevenLabsLogo } from './Icons';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
}

interface ChatBotProps {
  project?: Project;
}

export function ChatBot({ project }: ChatBotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('ttool_chat_messages');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [
      {
        id: 'welcome-msg',
        sender: 'bot',
        text: '¡Hola! Soy tu asistente de traducción audiovisual y doblaje. Puedo ayudarte a ajustar líneas para sincronización labial, adaptar modismos entre España y Latinoamérica o revisar la métrica silábica. ¿Qué necesitas?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ];
  });

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem('ttool_chat_messages', JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    const handleUpdate = () => {
      try {
        const saved = localStorage.getItem('ttool_chat_messages');
        if (saved) setMessages(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    };
    window.addEventListener('ttool_chat_updated', handleUpdate);
    return () => window.removeEventListener('ttool_chat_updated', handleUpdate);
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSend = async (textToSend?: string) => {
    const query = textToSend || input;
    if (!query.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: query.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages(prev => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setIsLoading(true);

    try {
      const currentRowsSummary = project?.tasks?.[0]?.rows?.slice(0, 5)
        .map(r => `[${r.speaker}] ${r.transcription} -> ${r.translation}`)
        .join('\n') || '';

      const reply = await chatWithAssistantApi({
        message: query.trim(),
        history: messages.map(m => ({ sender: m.sender, text: m.text })),
        projectName: project?.name || 'Dubbing Project',
        dialect: project?.dialect || 'es-ES',
        glossary: project?.glossary || [],
        currentRowsSummary,
      });

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages(prev => [...prev, botMsg]);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = () => {
    if (confirm('¿Vaciar historial de conversación?')) {
      const reset = [
        {
          id: 'welcome-msg',
          sender: 'bot' as const,
          text: 'Historial reiniciado. ¿En qué te ayudo hoy con el doblaje?',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
      setMessages(reset);
      localStorage.setItem('ttool_chat_messages', JSON.stringify(reset));
    }
  };

  const quickPrompts = [
    'Ajustar sílabas para sincro labial',
    'Adaptar a modismo peninsular (España)',
    'Hacer más natural y coloquial',
    'Consultar términos de glosario',
  ];

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {/* Floating Toggle Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2.5 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-xl hover:shadow-indigo-500/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
        >
          <div className="w-5 h-5 flex items-center justify-center">
            <ElevenLabsLogo className="w-5 h-5" />
          </div>
          <span className="text-sm font-semibold">Asistente Doblaje</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="w-96 h-[540px] max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="p-3.5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
                <ElevenLabsLogo className="w-4 h-4 text-indigo-400" />
              </div>
              <div>
                <div className="text-xs font-bold leading-tight flex items-center gap-1.5">
                  Asistente IA de Doblaje
                  <span className="text-[10px] font-normal px-1.5 py-0.2 bg-indigo-500/30 text-indigo-200 rounded">
                    {project?.dialect || 'es-ES'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 leading-tight">
                  {project?.name || 'TTool'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={handleClearHistory}
                className="p-1.5 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors"
                title="Vaciar chat"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors"
                title="Cerrar"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick prompt pills */}
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200/80 flex gap-1.5 overflow-x-auto text-[11px] no-scrollbar">
            {quickPrompts.map((qp, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(qp)}
                className="shrink-0 px-2.5 py-1 bg-white border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 rounded-full transition-colors font-medium shadow-2xs"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Messages list */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
            {messages.map(msg => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-indigo-600 text-white rounded-br-xs shadow-xs'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs shadow-2xs'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 px-1">{msg.timestamp}</span>
              </div>
            ))}
            {isLoading && (
              <div className="flex items-center gap-2 p-3 bg-white border border-slate-200 rounded-2xl max-w-[70%] text-xs text-slate-500 shadow-2xs">
                <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
                <span>Pensando sincronización...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={e => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              placeholder="Pregunta sobre sincro, rimas, dialecto..."
              value={input}
              onChange={e => setInput(e.target.value)}
              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="p-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl disabled:opacity-50 transition-colors shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
