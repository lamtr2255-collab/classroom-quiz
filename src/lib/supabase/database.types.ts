/**
 * Database schema types — Module M2 (Full 9-table schema, 8 enums, and 2 RPCs).
 * Mirrors:
 *   - supabase/migrations/0001_core_schema.sql
 *   - supabase/migrations/0002_rls_policies.sql
 *   - supabase/migrations/0003_grading_and_progress_rpc.sql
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
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: Database['public']['Enums']['user_role'];
          full_name: string;
          student_code: string | null;
          email: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role?: Database['public']['Enums']['user_role'];
          full_name: string;
          student_code?: string | null;
          email: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          role?: Database['public']['Enums']['user_role'];
          full_name?: string;
          student_code?: string | null;
          email?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          id: string;
          teacher_id: string;
          name: string;
          subject: string;
          join_code: string;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          name: string;
          subject?: string;
          join_code: string;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          name?: string;
          subject?: string;
          join_code?: string;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'classes_teacher_id_fkey';
            columns: ['teacher_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      class_members: {
        Row: {
          class_id: string;
          student_id: string;
          status: Database['public']['Enums']['class_member_status'];
          joined_at: string;
        };
        Insert: {
          class_id: string;
          student_id: string;
          status?: Database['public']['Enums']['class_member_status'];
          joined_at?: string;
        };
        Update: {
          class_id?: string;
          student_id?: string;
          status?: Database['public']['Enums']['class_member_status'];
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'class_members_class_id_fkey';
            columns: ['class_id'];
            isOneToOne: false;
            referencedRelation: 'classes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'class_members_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      question_items: {
        Row: {
          id: string;
          teacher_id: string;
          topic: string;
          tags: string[];
          difficulty: Database['public']['Enums']['question_difficulty'];
          item_type: Database['public']['Enums']['question_item_type'];
          prompt: string;
          public_payload: Json;
          answer_payload: Json;
          explanation: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          topic?: string;
          tags?: string[];
          difficulty?: Database['public']['Enums']['question_difficulty'];
          item_type: Database['public']['Enums']['question_item_type'];
          prompt: string;
          public_payload?: Json;
          answer_payload: Json;
          explanation?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          topic?: string;
          tags?: string[];
          difficulty?: Database['public']['Enums']['question_difficulty'];
          item_type?: Database['public']['Enums']['question_item_type'];
          prompt?: string;
          public_payload?: Json;
          answer_payload?: Json;
          explanation?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'question_items_teacher_id_fkey';
            columns: ['teacher_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      assignments: {
        Row: {
          id: string;
          class_id: string;
          teacher_id: string;
          title: string;
          description: string;
          mode: Database['public']['Enums']['assignment_mode'];
          time_limit_min: number | null;
          max_attempts: number | null;
          due_at: string | null;
          show_answer_policy: Database['public']['Enums']['show_answer_policy'];
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          teacher_id: string;
          title: string;
          description?: string;
          mode?: Database['public']['Enums']['assignment_mode'];
          time_limit_min?: number | null;
          max_attempts?: number | null;
          due_at?: string | null;
          show_answer_policy?: Database['public']['Enums']['show_answer_policy'];
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          teacher_id?: string;
          title?: string;
          description?: string;
          mode?: Database['public']['Enums']['assignment_mode'];
          time_limit_min?: number | null;
          max_attempts?: number | null;
          due_at?: string | null;
          show_answer_policy?: Database['public']['Enums']['show_answer_policy'];
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'assignments_class_id_fkey';
            columns: ['class_id'];
            isOneToOne: false;
            referencedRelation: 'classes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'assignments_teacher_id_fkey';
            columns: ['teacher_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      assignment_items: {
        Row: {
          id: string;
          assignment_id: string;
          source_item_id: string | null;
          order_index: number;
          points: number;
          item_type: Database['public']['Enums']['question_item_type'];
          prompt_snapshot: string;
          public_payload_snapshot: Json;
          answer_payload_snapshot: Json;
          explanation_snapshot: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          assignment_id: string;
          source_item_id?: string | null;
          order_index: number;
          points?: number;
          item_type: Database['public']['Enums']['question_item_type'];
          prompt_snapshot: string;
          public_payload_snapshot?: Json;
          answer_payload_snapshot: Json;
          explanation_snapshot?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          assignment_id?: string;
          source_item_id?: string | null;
          order_index?: number;
          points?: number;
          item_type?: Database['public']['Enums']['question_item_type'];
          prompt_snapshot?: string;
          public_payload_snapshot?: Json;
          answer_payload_snapshot?: Json;
          explanation_snapshot?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'assignment_items_assignment_id_fkey';
            columns: ['assignment_id'];
            isOneToOne: false;
            referencedRelation: 'assignments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'assignment_items_source_item_id_fkey';
            columns: ['source_item_id'];
            isOneToOne: false;
            referencedRelation: 'question_items';
            referencedColumns: ['id'];
          },
        ];
      };
      attempts: {
        Row: {
          id: string;
          assignment_id: string;
          student_id: string;
          attempt_number: number;
          status: Database['public']['Enums']['attempt_status'];
          started_at: string;
          submitted_at: string | null;
          score_10: number | null;
          earned_points: number;
          max_points: number;
          correct_count: number;
          total_count: number;
          time_spent_sec: number;
        };
        Insert: {
          id?: string;
          assignment_id: string;
          student_id: string;
          attempt_number?: number;
          status?: Database['public']['Enums']['attempt_status'];
          started_at?: string;
          submitted_at?: string | null;
          score_10?: number | null;
          earned_points?: number;
          max_points?: number;
          correct_count?: number;
          total_count?: number;
          time_spent_sec?: number;
        };
        Update: {
          id?: string;
          assignment_id?: string;
          student_id?: string;
          attempt_number?: number;
          status?: Database['public']['Enums']['attempt_status'];
          started_at?: string;
          submitted_at?: string | null;
          score_10?: number | null;
          earned_points?: number;
          max_points?: number;
          correct_count?: number;
          total_count?: number;
          time_spent_sec?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'attempts_assignment_id_fkey';
            columns: ['assignment_id'];
            isOneToOne: false;
            referencedRelation: 'assignments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attempts_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      attempt_answers: {
        Row: {
          id: string;
          attempt_id: string;
          assignment_item_id: string;
          response_json: Json;
          is_correct: boolean;
          points_awarded: number;
          answered_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          assignment_item_id: string;
          response_json: Json;
          is_correct?: boolean;
          points_awarded?: number;
          answered_at?: string;
        };
        Update: {
          id?: string;
          attempt_id?: string;
          assignment_item_id?: string;
          response_json?: Json;
          is_correct?: boolean;
          points_awarded?: number;
          answered_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attempt_answers_attempt_id_fkey';
            columns: ['attempt_id'];
            isOneToOne: false;
            referencedRelation: 'attempts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attempt_answers_assignment_item_id_fkey';
            columns: ['assignment_item_id'];
            isOneToOne: false;
            referencedRelation: 'assignment_items';
            referencedColumns: ['id'];
          },
        ];
      };
      flashcard_progress: {
        Row: {
          student_id: string;
          assignment_item_id: string;
          box_level: number;
          last_rating: Database['public']['Enums']['flashcard_rating'];
          review_count: number;
          mastered_at: string | null;
          next_review_at: string;
          updated_at: string;
        };
        Insert: {
          student_id: string;
          assignment_item_id: string;
          box_level?: number;
          last_rating: Database['public']['Enums']['flashcard_rating'];
          review_count?: number;
          mastered_at?: string | null;
          next_review_at: string;
          updated_at?: string;
        };
        Update: {
          student_id?: string;
          assignment_item_id?: string;
          box_level?: number;
          last_rating?: Database['public']['Enums']['flashcard_rating'];
          review_count?: number;
          mastered_at?: string | null;
          next_review_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'flashcard_progress_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flashcard_progress_assignment_item_id_fkey';
            columns: ['assignment_item_id'];
            isOneToOne: false;
            referencedRelation: 'assignment_items';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_assignment_public_items: {
        Args: {
          p_assignment_id: string;
        };
        Returns: {
          id: string;
          assignment_id: string;
          order_index: number;
          points: number;
          item_type: Database['public']['Enums']['question_item_type'];
          prompt_snapshot: string;
          public_payload_snapshot: Json;
        }[];
      };
      submit_graded_attempt: {
        Args: {
          p_attempt_id: string;
          p_answers: Json;
          p_earned_points: number;
          p_max_points: number;
          p_score_10: number;
          p_correct_count: number;
          p_total_count: number;
          p_grace_seconds?: number;
        };
        Returns: Database['public']['Tables']['attempts']['Row'];
      };
    };
    Enums: {
      user_role: 'teacher' | 'student';
      question_item_type: 'mcq' | 'true_false' | 'fill_blank' | 'flashcard';
      question_difficulty: 'easy' | 'medium' | 'hard';
      assignment_mode: 'practice' | 'exam' | 'flashcard_deck' | 'mixed';
      show_answer_policy: 'immediate' | 'after_submit' | 'after_due';
      attempt_status: 'in_progress' | 'submitted' | 'expired';
      flashcard_rating: 'again' | 'hard' | 'mastered';
      class_member_status: 'active' | 'removed';
    };
    CompositeTypes: Record<string, never>;
  };
};

export type PublicSchema = Database['public'];

export type Tables<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Row'];

export type TablesInsert<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Insert'];

export type TablesUpdate<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Update'];

export type Enums<T extends keyof PublicSchema['Enums']> =
  PublicSchema['Enums'][T];

export type PublicAssignmentItem =
  PublicSchema['Functions']['get_assignment_public_items']['Returns'][number];
