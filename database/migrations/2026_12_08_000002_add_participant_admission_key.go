package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addParticipantAdmissionKey(ctx context.Context) error {
	return schema.Alter(ctx, "participants", func(table *schema.Blueprint) {
		table.String("admission_key").Length(64).Nullable()
		table.Unique("room_id", "admission_key")
	})
}
