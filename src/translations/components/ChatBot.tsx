import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Loader2, User, Maximize2, Minimize2, Trash2 } from 'lucide-react';
import { sendChatMessage } from '../lib/gemini';
import { Project } from '../types';

const GeminiIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12.0001 21.4142C12.0001 21.4142 12.0001 15.0001 18.4142 15.0001C18.4142 15.0001 12.0001 15.0001 12.0001 8.58588C12.0001 8.58588 12.0001 15.0001 5.58588 15.0001C5.58588 15.0001 12.0001 15.0001 12.0001 21.4142Z" fill="currentColor" />
    <path d="M19.5 9.5C19.5 9.5 19.5 6.5 22.5 6.5C22.5 6.5 19.5 6.5 19.5 3.5C19.5 3.5 19.5 6.5 16.5 6.5C16.5 6.5 19.5 6.5 19.5 9.5Z" fill="currentColor" />
  </svg>
);

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface ChatBotProps {
  project?: Project;
}

export function ChatBot({ project }: ChatBotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('ttool_chat_messages');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Save messages to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('ttool_chat_messages', JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    const handleStorageUpdate = () => {
      const saved = localStorage.getItem('ttool_chat_messages');
      if (saved) {
        try {
          setMessages(JSON.parse(saved));
        } catch (e) {
          // ignore
        }
      }
    };
    window.addEventListener('ttool_chat_updated', handleStorageUpdate);
    return () => window.removeEventListener('ttool_chat_updated', handleStorageUpdate);
  }, []);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([{ id: 'welcome', role: 'model', text: 'Hi! I am the TTool AI assistant. How can I help you with your translations today?' }]);
    }
  }, [isOpen, messages.length]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const handleConfirmClearChat = () => {
    setMessages([{ id: 'welcome', role: 'model', text: 'Hi! I am the TTool AI assistant. How can I help you with your translations today?' }]);
    setConfirmClear(false);
  };

  const getProjectContext = () => {
    let contextStr = 'You are a helpful AI assistant for a dubbing translation tool called TTool. You help users with translation, grammar, terminology, and general questions about the tool.';
    if (project) {
      contextStr += `\n\nCURRENT PROJECT CONTEXT:\n`;
      contextStr += `- Project Name: ${project.name}\n`;
      contextStr += `- Source Language: English\n`;
      contextStr += `- Target Language/Dialect: ${project.dialect}\n`;
      if (project.description) {
        contextStr += `- Project Description: ${project.description}\n`;
      }
      if (project.glossary && project.glossary.length > 0) {
        contextStr += `- Glossary:\n`;
        project.glossary.forEach(term => {
          contextStr += `  * ${term.english} -> ${term.spanish}\n`;
        });
      }
    }
    return contextStr;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = { id: Date.now().toString(), role: 'user', text: input.trim() };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput('');
    setIsLoading(true);

    try {
      const responseText = await sendChatMessage(userMessage.text, updatedMessages, getProjectContext());
      const modelMessage: Message = { id: (Date.now() + 1).toString(), role: 'model', text: responseText || 'Sorry, I could not generate a response.' };
      setMessages(prev => [...prev, modelMessage]);
    } catch (error: any) {
      console.error('Chat error:', error);
      const errorMessage: Message = { id: (Date.now() + 1).toString(), role: 'model', text: error?.message || 'Sorry, I encountered an error. Please try again.' };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {isOpen && isExpanded && (
        <div 
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[60] animate-in fade-in duration-200" 
          onClick={() => setIsExpanded(false)} 
        />
      )}
      <div className={`fixed z-[70] flex flex-col ${
        isExpanded 
          ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[95vw] max-w-4xl h-[85vh]' 
          : 'bottom-6 right-6 items-end'
      }`}>
        {isOpen && (
          <div className={`bg-slate-900 border border-slate-800 shadow-2xl rounded-2xl flex flex-col overflow-hidden animate-in fade-in duration-200 ${
            isExpanded 
              ? 'w-full h-full zoom-in-95' 
              : 'w-80 sm:w-96 h-[500px] max-h-[80vh] mb-4 slide-in-from-bottom-5'
          }`}>
            <div className="bg-slate-950 text-slate-200 px-4 py-3 flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2 text-blue-400">
                <GeminiIcon className="w-5 h-5" />
                <h3 className="font-semibold text-slate-200">Gemini Assistant</h3>
              </div>
              <div className="flex items-center gap-1">
                <button 
                  onClick={() => setConfirmClear(prev => !prev)}
                  className="text-slate-400 hover:text-red-400 transition-colors p-1.5 rounded-md hover:bg-slate-800 cursor-pointer"
                  title="Clear Chat"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button 
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="text-slate-400 hover:text-white transition-colors p-1.5 rounded-md hover:bg-slate-800 cursor-pointer"
                  title={isExpanded ? "Minimize" : "Expand"}
                >
                  {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button 
                  onClick={() => { setIsOpen(false); setIsExpanded(false); setConfirmClear(false); }}
                  className="text-slate-400 hover:text-white transition-colors p-1.5 rounded-md hover:bg-slate-800 cursor-pointer"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {confirmClear && (
              <div className="bg-slate-900 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-300">Clear chat history?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmClearChat}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-medium rounded-md transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-900">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${msg.role === 'user' ? 'bg-indigo-500/20 text-indigo-400' : 'bg-blue-500/20 text-blue-400'}`}>
                  {msg.role === 'user' ? <User className="w-4 h-4" /> : <GeminiIcon className="w-4 h-4" />}
                </div>
                <div className={`px-4 py-2 rounded-2xl max-w-[75%] text-sm ${
                  msg.role === 'user' 
                    ? 'bg-indigo-600 text-white rounded-tr-sm' 
                    : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-tl-sm shadow-sm'
                }`}>
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex gap-3">
                <div className="shrink-0 w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center">
                  <GeminiIcon className="w-4 h-4" />
                </div>
                <div className="px-4 py-3 rounded-2xl bg-slate-800 border border-slate-700 text-slate-400 rounded-tl-sm shadow-sm flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-xs">Thinking...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-3 bg-slate-950 border-t border-slate-800 shrink-0">
            <div className="relative flex items-center">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Gemini..."
                className="w-full pl-4 pr-12 py-2.5 bg-slate-900 border-transparent focus:bg-slate-900 border focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 rounded-xl text-sm text-slate-200 placeholder-slate-500 transition-all outline-none"
                disabled={isLoading}
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="absolute right-1.5 p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-lg disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {!isExpanded && (
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300 hover:scale-105 shrink-0 ${
            isOpen ? 'bg-slate-800 text-white' : 'bg-slate-900 text-blue-400 hover:bg-slate-800'
          }`}
        >
          {isOpen ? <X className="w-6 h-6" /> : <GeminiIcon className="w-7 h-7" />}
        </button>
      )}
    </div>
    </>
  );
}
