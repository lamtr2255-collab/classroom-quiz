/**
 * Database schema types — Foundation baseline (M0).
 * Will be populated with the full 9-table schema and RPC signatures in Module M2.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: Record<
      string,
      {
        Row: Record<string, Json>;
        Insert: Record<string, Json>;
        Update: Record<string, Json>;
        Relationships: [];
      }
    >;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      user_role: 'teacher' | 'student';
      question_item_type: 'mcq' | 'true_false' | 'fill_blank' | 'flashcard';
      assignment_mode: 'practice' | 'exam' | 'flashcard_deck' | 'mixed';
      show_answer_policy: 'immediate' | 'after_submit' | 'after_due';
      attempt_status: 'in_progress' | 'submitted' | 'expired';
      flashcard_rating: 'again' | 'hard' | 'mastered';
    };
    CompositeTypes: Record<string, never>;
  };
};
