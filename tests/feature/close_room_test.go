package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"

	"app/tests"
)

func TestClosingOneRoomRequiresConfirmation(t *testing.T) {
	c := tests.New(t)
	a, host := createRoom(t, c.Context())
	b, otherHost := createRoom(t, c.Context())
	join(c, a, "空")
	join(c, b, "海")
	press(c, a, 1)
	cmd := fmt.Sprintf("room:close --room=%d", a.ID)
	c.Command("room:close --code=" + a.JoinCode).AssertSuccessful().AssertOutputContains(fmt.Sprintf("部屋 %d、参加コード %s、参加者 1 人", a.ID, a.JoinCode))
	c.Command("room:close --code=" + a.JoinCode + " --confirm").AssertFailed()
	c.Command(cmd).AssertSuccessful()
	c.AssertDatabaseCount("participants", 2)
	c.Get("/host/" + host).AssertOK()
	for range 2 {
		if res := c.Command(cmd + " --confirm"); res.Err != nil {
			t.Fatal(res.Err)
		}
	}
	c.AssertDatabaseCount("participants", 1)
	c.AssertDatabaseHas("participants", db.Values{"room_id": b.ID, "nickname": "海"})
	c.Get(joinPath(a)).AssertNotFound()
	c.Get("/host/" + host).AssertNotFound()
	c.Get("/host/" + otherHost).AssertOK()
}
