include $(DEVKITPRO)/wups/share/wups_rules

TARGET := WiiStreetU-Direct
DEPSDIR := .
CPPFLAGS += -I$(WUT_ROOT)/include -I$(WUPS_ROOT)/include -I$(DEVKITPRO)/portlibs/wiiu/include -I$(DEVKITPRO)/wums/include -I$(DEVKITPRO)/portlibs/ppc/include
CFLAGS += $(MACHDEP) -Wall -Wextra -Werror -O2
CXXFLAGS += $(CFLAGS)
LDFLAGS += $(MACHDEP) $(RPXSPECS) $(WUPSSPECS)
LDLIBS += -L$(WUPS_ROOT)/lib -L$(WUT_ROOT)/lib -L$(DEVKITPRO)/wums/lib -lwups -lwut -lcurlwrapper -lcontentredirection -L$(DEVKITPRO)/portlibs/ppc/lib -lpng -lz

all: $(TARGET).wps

$(TARGET).elf: streetview.o save-repair.o native-fixes.o guide-rings.o
	$(CXX) $(LDFLAGS) $^ $(LDLIBS) -o $@

streetview.o save-repair.o: wii-street-u-title.h

native-fixes.h: ../patch_native.py ../payload/native-fixes.json
	python3 ../patch_native.py --c-table > $@.tmp
	mv $@.tmp $@

streetview.o: google-roots.h

streetview.o guide-rings.o: guide-rings.h

native-fixes.o: native-fixes.h wii-street-u-title.h

.PHONY: all
