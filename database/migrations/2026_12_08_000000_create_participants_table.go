package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createParticipantsTable(ctx context.Context) error {
	return schema.Create(ctx, "participants", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("room_id").Constrained().CascadeOnDelete()
		table.String("nickname").Length(12)
		table.Timestamps()

		table.Unique("room_id", "nickname")
	})
}
