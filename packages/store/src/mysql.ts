import type {
  DocStore,
  KbDoc,
  QaTemplate,
  Session,
  SessionStore,
  Store,
  TemplateStore,
} from "@themis/contracts";

/*
阶段 2 DDL 草案：

CREATE TABLE sessions (
  conversation_id VARCHAR(255) PRIMARY KEY,
  group_id VARCHAR(255) NOT NULL,
  payload JSON NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE templates (
  group_id VARCHAR(255) NOT NULL,
  family VARCHAR(255) NOT NULL,
  payload JSON NOT NULL,
  PRIMARY KEY (group_id, family),
  INDEX idx_templates_group_id (group_id)
);

CREATE TABLE docs (
  group_id VARCHAR(255) NOT NULL,
  doc_id VARCHAR(255) NOT NULL,
  payload JSON NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (group_id, doc_id),
  INDEX idx_docs_group_id (group_id)
);
*/

const notImplemented = (): never => {
  throw new Error("mysql driver not implemented (phase 2+)");
};

export class MySqlSessionStore implements SessionStore {
  async load(_conversationId: string): Promise<Session | null> {
    return notImplemented();
  }

  async save(_session: Session): Promise<void> {
    return notImplemented();
  }
}

export class MySqlTemplateStore implements TemplateStore {
  async byGroup(_groupId: string): Promise<QaTemplate[]> {
    return notImplemented();
  }

  async upsert(_template: QaTemplate): Promise<void> {
    return notImplemented();
  }

  async searchByKeywords(_groupId: string, _keywordsText: string, _limit: number) {
    return notImplemented();
  }
}

export class MySqlDocStore implements DocStore {
  async upsert(_doc: KbDoc): Promise<void> {
    return notImplemented();
  }

  async list(_groupId: string): Promise<KbDoc[]> {
    return notImplemented();
  }

  async remove(_groupId: string, _docId: string): Promise<void> {
    return notImplemented();
  }
}

export class MySqlStore implements Store {
  readonly sessions: SessionStore = new MySqlSessionStore();
  readonly templates: TemplateStore = new MySqlTemplateStore();
  readonly docs: DocStore = new MySqlDocStore();

  async close(): Promise<void> {
    return notImplemented();
  }
}
