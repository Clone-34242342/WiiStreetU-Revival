include $(DEVKITPRO)/wups/share/wups_rules

TARGET := WiiStreetU-Direct
DEPSDIR := .
CPPFLAGS += -I$(WUT_ROOT)/include -I$(WUPS_ROOT)/include -I$(DEVKITPRO)/portlibs/wiiu/include -I$(DEVKITPRO)/wums/include
CFLAGS += $(MACHDEP) -Wall -Wextra -Werror -O2
CXXFLAGS += $(CFLAGS)
LDFLAGS += $(MACHDEP) $(RPXSPECS) $(WUPSSPECS)
LDLIBS += -L$(WUPS_ROOT)/lib -L$(WUT_ROOT)/lib -L$(DEVKITPRO)/wums/lib -lwups -lwut -lcurlwrapper -lcontentredirection

all: $(TARGET).wps

$(TARGET).elf: streetview.o save-repair.o native-fixes.o
	$(CXX) $(LDFLAGS) $^ $(LDLIBS) -o $@

streetview.o save-repair.o: wii-street-u-title.h

native-fixes.h: ../patch_native.py ../payload/native-fixes.json
	python3 ../patch_native.py --c-table > $@.tmp
	mv $@.tmp $@

native-fixes.o: native-fixes.h wii-street-u-title.h

.PHONY: all
