
import React, { useState } from 'react';
import { Note } from '../types';

interface NotesSectionProps {
    notes: Note[];
    onAddNote: (note: Omit<Note, 'id'>) => void;
    onUpdateNote: (note: Note) => void;
    onDeleteNote: (id: string) => void;
}

const NotesSection: React.FC<NotesSectionProps> = ({ notes, onAddNote, onUpdateNote, onDeleteNote }) => {
    const getTodayString = () => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const [date, setDate] = useState(getTodayString());
    const [description, setDescription] = useState('');
    const [editingNote, setEditingNote] = useState<Note | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!date || !description.trim()) return;

        const noteDate = new Date(date);
        
        if (editingNote) {
            onUpdateNote({ ...editingNote, date: noteDate, description });
            setEditingNote(null);
        } else {
            onAddNote({ date: noteDate, description });
        }
        
        setDate(getTodayString());
        setDescription('');
    };

    const handleEdit = (note: Note) => {
        setEditingNote(note);
        const d = note.date;
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        setDate(`${year}-${month}-${day}`);
        setDescription(note.description);
    };

    const formatDate = (date: Date): string => {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    const sortedNotes = [...notes].sort((a, b) => b.date.getTime() - a.date.getTime());

    const inputBaseClasses = "mt-1 block w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-all shadow-xs";

    return (
        <div className="bg-white/85 shadow-md shadow-slate-200/50 border border-slate-200/90 rounded-2xl p-6 mt-8 backdrop-blur-md">
            <h2 className="text-xl font-bold text-slate-900 mb-4 tracking-tight">Notes</h2>
            
            <form onSubmit={handleSubmit} className="mb-8 bg-slate-50/80 p-4 rounded-xl border border-slate-200/80">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                    <div>
                        <label htmlFor="note-date" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Date</label>
                        <input
                            type="date"
                            id="note-date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className={inputBaseClasses}
                            required
                        />
                    </div>
                    <div className="md:col-span-2">
                        <label htmlFor="note-desc" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Description</label>
                        <input
                            type="text"
                            id="note-desc"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className={inputBaseClasses}
                            placeholder="Add a note for this day..."
                            required
                        />
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="submit"
                            className="w-full justify-center py-2.5 px-4 border border-indigo-600 rounded-xl shadow-md shadow-indigo-500/20 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all cursor-pointer"
                        >
                            {editingNote ? 'Update Note' : 'Add Note'}
                        </button>
                        {editingNote && (
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingNote(null);
                                    setDate(getTodayString());
                                    setDescription('');
                                }}
                                className="px-3 py-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 transition-all cursor-pointer"
                            >
                                Cancel
                            </button>
                        )}
                    </div>
                </div>
            </form>

            <div className="overflow-x-auto rounded-xl border border-slate-200/90">
                <table className="w-full divide-y divide-slate-200/90 table-fixed">
                    <thead className="bg-slate-50/90">
                        <tr>
                            <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[20%]">Date</th>
                            <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[60%]">Description</th>
                            <th scope="col" className="relative px-6 py-3 w-[20%]"><span className="sr-only">Actions</span></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                        {sortedNotes.length === 0 ? (
                            <tr>
                                <td colSpan={3} className="px-6 py-8 text-center text-xs text-slate-400">No notes added yet.</td>
                            </tr>
                        ) : sortedNotes.map((note) => (
                            <tr key={note.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="px-6 py-4 whitespace-nowrap text-xs font-mono text-slate-500">{formatDate(note.date)}</td>
                                <td className="px-6 py-4 text-xs text-slate-800">{note.description}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-right text-xs font-medium">
                                    <div className="flex items-center justify-end gap-3">
                                        <button
                                            onClick={() => handleEdit(note)}
                                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-colors"
                                            aria-label="Edit note"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" />
                                            </svg>
                                        </button>
                                        <button
                                            onClick={() => onDeleteNote(note.id)}
                                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-rose-600 transition-colors"
                                            aria-label="Delete note"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default NotesSection;
