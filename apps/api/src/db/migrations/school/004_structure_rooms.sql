-- Complete the Sierra Leone 6+3+3 class structure and add rooms.
-- Safe to run on existing schools: everything is idempotent and existing
-- class names, streams and LeoneSIS data are preserved.

-- 1. All standard classes (PS Class 1-6, JSS 1-3, SSS 1-3).
INSERT INTO classes (name, level, seq) VALUES
  ('Class 1','primary',1), ('Class 2','primary',2), ('Class 3','primary',3),
  ('Class 4','primary',4), ('Class 5','primary',5), ('Class 6','primary',6),
  ('JSS 1','jss',1), ('JSS 2','jss',2), ('JSS 3','jss',3),
  ('SSS 1','sss',1), ('SSS 2','sss',2), ('SSS 3','sss',3)
ON CONFLICT (name) DO NOTHING;

-- 2. Promotion chain, only where a class has no next class configured.
UPDATE classes c SET next_class_id = n.id
FROM (VALUES
  ('Class 1','Class 2'), ('Class 2','Class 3'), ('Class 3','Class 4'),
  ('Class 4','Class 5'), ('Class 5','Class 6'),
  ('JSS 1','JSS 2'), ('JSS 2','JSS 3'), ('SSS 1','SSS 2'), ('SSS 2','SSS 3')
) AS chain(from_name, to_name)
JOIN classes n ON n.name = chain.to_name
WHERE c.name = chain.from_name AND c.next_class_id IS NULL;

-- 3. SSS streams (Science, Commerce, Art). Existing streams such as A/B are kept.
INSERT INTO streams (class_id, name)
SELECT c.id, s.name
FROM classes c CROSS JOIN (VALUES ('Science'), ('Commerce'), ('Art')) AS s(name)
WHERE c.level = 'sss'
ON CONFLICT (class_id, name) DO NOTHING;

-- 4. Rooms. PS/JSS rooms belong to the class; SSS rooms belong to a stream.
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  stream_id UUID REFERENCES streams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rooms_class ON rooms (class_id, name) WHERE stream_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_rooms_stream ON rooms (stream_id, name) WHERE stream_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_rooms_class ON rooms (class_id);

INSERT INTO rooms (class_id, name)
SELECT c.id, r.name
FROM classes c CROSS JOIN (VALUES ('Room A'), ('Room B')) AS r(name)
WHERE c.level IN ('primary', 'jss')
ON CONFLICT DO NOTHING;

INSERT INTO rooms (class_id, stream_id, name)
SELECT st.class_id, st.id, r.name
FROM streams st
JOIN classes c ON c.id = st.class_id AND c.level = 'sss'
CROSS JOIN (VALUES ('Room A'), ('Room B')) AS r(name)
WHERE st.name IN ('Science', 'Commerce', 'Art')
ON CONFLICT DO NOTHING;

-- 5. Students can be assigned to a room.
ALTER TABLE students ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES rooms(id) ON DELETE SET NULL;
