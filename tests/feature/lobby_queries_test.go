package feature_test

import (
	"context"
	"fmt"
	"strings"
	"testing"

	laravel "go.laravel.com"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/services"
	"app/tests"
)

// Count only product queries. The session and framework metadata have their own storage.
func TestLobbyQueriesFollowTheRequestedProps(t *testing.T) {
	var queries []string
	client := tests.New(t, laraveltest.OptionFunc(func(_ testing.TB, options *laravel.Options) {
		options.QueryListener = func(_ context.Context, q db.ExecutedQuery) {
			sql := strings.ToLower(q.SQL)
			if strings.Contains(sql, "rooms") || strings.Contains(sql, "participants") {
				queries = append(queries, sql)
			}
		}
	}))
	room, token := createRoom(t, client.Context())
	player := joinDirectly(t, client, room, "光")
	desk := services.From(client.Context()).Buzz
	for i := range 2 {
		queries = nil
		if _, err := desk.Press(client.Context(), room, player, 1); err != nil {
			t.Fatal(err)
		}
		if len(queries) != 1 || !strings.HasPrefix(queries[0], "update") {
			t.Errorf("press %d: %v", i, queries)
		}
	}
	host := client.Get("/host/" + token).AssertOK()
	queries = nil
	host.ReloadOnly("nicknames").AssertProp("nicknames", []string{"光"})
	if len(queries) != 2 {
		t.Errorf("host roster: %v", queries)
	}
	queries = nil
	host.ReloadOnly("questionNo", "winner").AssertProp("winner", "光").AssertProp("questionNo", 1)
	if len(queries) != 2 {
		t.Errorf("host question: %v", queries)
	}

	// One polling interval with a projected host and sixteen participating screens.
	reads := len(queries)
	for i := range simultaneousDevices {
		guest := client.NewBrowser()
		join(guest, room, fmt.Sprintf("席%d", i)).AssertOK()
		page := guest.Get(playPath(room)).AssertOK()
		queries = nil
		page.ReloadOnly("questionNo", "winner").AssertProp("winner", "光")
		reads += len(queries)
	}
	if reads != 2+3*simultaneousDevices {
		t.Fatalf("host and %d participants: %d product queries per poll", simultaneousDevices, reads)
	}
}
