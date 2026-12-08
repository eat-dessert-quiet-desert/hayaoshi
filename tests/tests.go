package tests

import (
	"path/filepath"
	"testing"

	"go.laravel.com/laraveltest"

	"app/bootstrap"
)

func New(t testing.TB, with ...laraveltest.Option) *laraveltest.Client {
	with = append([]laraveltest.Option{
		laraveltest.Env(env("sqlite::memory:")),
		laraveltest.RefreshDatabase,
	}, with...)

	return laraveltest.New(t, bootstrap.Options(), with...)
}

// NewWithoutSharedTransaction is for tests that send requests at the same moment. New runs a whole test
// inside one transaction, which executes one statement at a time, so simultaneous requests would never
// meet in the database. Here the database is a file of the test's own and every request takes its own
// connection from the pool, as in the running application.
func NewWithoutSharedTransaction(t testing.TB) *laraveltest.Client {
	t.Helper()

	client := laraveltest.New(t, bootstrap.Options(),
		laraveltest.Env(env("sqlite:"+filepath.Join(t.TempDir(), "database.sqlite"))),
	)
	if result := client.Command("migrate --force"); result.Err != nil {
		t.Fatalf("migrate: %v", result.Err)
	}

	return client
}

func env(databaseURL string) map[string]string {
	return map[string]string{
		"APP_URL":              "http://example.com",
		"APP_ENV":              "testing",
		"APP_DEBUG":            "true",
		"BCRYPT_ROUNDS":        "4",
		"BROADCAST_CONNECTION": "discard",
		"CACHE_STORE":          "memory",
		"DATABASE_URL":         databaseURL,
		"FEATURE_STORE":        "memory",
		"INERTIA_SSR":          "false",
		"MAIL_MAILER":          "log",
		"OTEL_SDK_DISABLED":    "true",
		"QUEUE_CONNECTION":     "sync",
		"SEARCH_ENGINE":        "database",
		"SESSION_DRIVER":       "memory",
		"SMS_SENDER":           "log",
		"WORKFLOW_STORE":       "memory",
	}
}
